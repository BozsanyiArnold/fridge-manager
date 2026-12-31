import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { Accounts } from './accounts.js';
import { checkOrigin, Sessions } from './login.controller.js';

type Viewer = Request & { userId: string };

@Injectable()
export class InventoryGuard implements CanActivate {
  constructor(private readonly sessions: Sessions) {}
  async canActivate(context: ExecutionContext) {
    const http = context.switchToHttp();
    const request = http.getRequest<Viewer>();
    const response = http.getResponse<Response>();
    response.setHeader('Cache-Control', 'private, no-store');
    const { origin, cookie } = request.headers;
    const write = ['POST', 'PATCH', 'DELETE'].includes(request.method);
    if (write || origin) checkOrigin(origin);
    const session = await this.sessions.authenticate(
      cookie ?? '',
      write || request.headers['x-user-activity'] === '1',
      response,
    );
    request.userId = session.user_id;
    return true;
  }
}

const name = z.string().trim().min(1).max(100);
const batch = z.strictObject({
  name,
  amount: z
    .number()
    .positive()
    .max(999999999999.999)
    .refine((value) => Number(value.toFixed(3)) === value),
  expirationDate: z.iso.date().refine((value) => !value.startsWith('0000')),
  categories: z
    .array(z.string().trim().min(1).max(50))
    .min(1)
    .max(20)
    .refine(
      (labels) =>
        new Set(labels.map((label) => label.toLowerCase())).size ===
        labels.length,
    ),
  metricId: z.uuid().optional(),
  newMetricLabel: name.optional(),
});
const edit = batch.partial();
function validate<T>(schema: z.ZodType<T>, body: unknown) {
  const result = schema.safeParse(body);
  if (!result.success) throw new BadRequestException();
  return result.data;
}

const itemFields = `i.id,i.name,i.amount::float8 AS amount,i.categories,
 to_char(i.expiration_date,'YYYY-MM-DD') AS "expirationDate",
 json_build_object('id',m.id,'label',m.label,'deletedAt',m.deleted_at) AS metric`;

@Controller('api')
@UseGuards(InventoryGuard)
export class InventoryController {
  constructor(private readonly db: Accounts) {}

  @Get('fridges')
  list(@Req() user: Viewer) {
    return this.db.query(
      `SELECT f.id,f.name,viewer.role,u.email AS owner,
 coalesce(json_agg(json_build_object('id',i.id,'name',i.name,'expirationDate',to_char(i.expiration_date,'YYYY-MM-DD'))
 ORDER BY i.expiration_date,i.id) FILTER(WHERE i.id IS NOT NULL),'[]') AS items
 FROM fridge_member viewer JOIN fridge f ON f.id=viewer.fridge_id
 JOIN fridge_member creator ON creator.fridge_id=f.id AND creator.role='owner'
 JOIN app_user u ON u.id=creator.user_id
 LEFT JOIN item i ON i.fridge_id=f.id
 WHERE viewer.user_id=$1 GROUP BY f.id,viewer.role,u.email ORDER BY f.name,f.id`,
      [user.userId],
    );
  }

  @Post('fridges')
  async create(@Req() user: Viewer, @Body() body: unknown) {
    const input = validate(z.strictObject({ name }), body);
    const [fridge] = await this.db.query(
      `WITH created AS (
 INSERT INTO fridge(name) VALUES ($1) RETURNING id,name
 ), membership AS (
 INSERT INTO fridge_member(fridge_id,user_id,role) SELECT id,$2,'owner' FROM created RETURNING fridge_id
 ) SELECT id,name FROM created JOIN membership ON fridge_id=id`,
      [input.name, user.userId],
    );
    return fridge;
  }

  @Get('metrics')
  metrics(@Req() user: Viewer) {
    return this.db.query(
      'SELECT id,label FROM metric WHERE owner_id=$1 AND deleted_at IS NULL ORDER BY lower(label)',
      [user.userId],
    );
  }

  @Get('fridges/:fridge/categories')
  async categories(
    @Req() user: Viewer,
    @Param('fridge', ParseUUIDPipe) fridge: string,
  ) {
    const [result] = await this.db.query<{ labels: string[] }>(
      `SELECT ARRAY(SELECT label FROM fridge_category WHERE fridge_id=member.fridge_id ORDER BY lower(label)) AS labels
       FROM fridge_member member WHERE fridge_id=$1 AND user_id=$2`,
      [fridge, user.userId],
    );
    if (!result) throw new NotFoundException();
    return result.labels;
  }

  @Get('fridges/:fridge/items')
  async items(
    @Req() user: Viewer,
    @Param('fridge', ParseUUIDPipe) fridge: string,
  ) {
    const [result] = await this.db.query<{ items: unknown[] }>(
      `SELECT ARRAY(
 SELECT row_to_json(entry) FROM (
 SELECT ${itemFields} FROM item i JOIN metric m ON m.id=i.metric_id
 WHERE i.fridge_id=access.fridge_id ORDER BY i.expiration_date,i.id
 ) entry) AS items FROM fridge_member access WHERE fridge_id=$1 AND user_id=$2`,
      [fridge, user.userId],
    );
    if (!result) throw new NotFoundException();
    return result.items;
  }

  @Post('fridges/:fridge/items')
  add(
    @Req() user: Viewer,
    @Param('fridge', ParseUUIDPipe) fridge: string,
    @Body() body: unknown,
  ) {
    return this.save(user.userId, fridge, validate(batch, body));
  }

  @Patch('fridges/:fridge/items/:id')
  update(
    @Req() user: Viewer,
    @Param('fridge', ParseUUIDPipe) fridge: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.save(user.userId, fridge, validate(edit, body), id);
  }

  private async save(
    user: string,
    fridge: string,
    input: z.infer<typeof edit>,
    id?: string,
  ) {
    const { metricId, newMetricLabel, amount, categories, expirationDate } =
      input;
    if (
      !Object.keys(input).length ||
      (metricId && newMetricLabel) ||
      (!id && !metricId && !newMetricLabel)
    )
      throw new BadRequestException();

    // Lock membership and the target before creating a personal unit. A missing
    // batch or revoked membership must never leave a new unit behind.
    const target = id
      ? 'SELECT i.id,i.metric_id FROM item i JOIN allowed a ON a.fridge_id=i.fridge_id WHERE i.id=$3 FOR UPDATE OF i'
      : 'SELECT $3::uuid AS id,NULL::uuid AS metric_id FROM allowed';
    const write = id
      ? `UPDATE item SET name=coalesce($6,name),amount=coalesce($7,amount),
 categories=coalesce((SELECT array_agg(label ORDER BY position) FROM choices),categories),expiration_date=coalesce($9,expiration_date),metric_id=unit.id
 FROM unit WHERE item.id=$3 AND item.fridge_id=$1 RETURNING item.*`
      : `INSERT INTO item(fridge_id,name,amount,categories,expiration_date,metric_id)
 SELECT $1,$6,$7,ARRAY(SELECT label FROM choices ORDER BY position),$9,id FROM unit RETURNING *`;
    const [saved] = await this.db.query(
      `WITH allowed AS (
 SELECT fridge_id FROM fridge_member WHERE fridge_id=$1 AND user_id=$2 FOR SHARE
 ), target AS (${target}), typed AS (
 INSERT INTO metric(owner_id,label) SELECT $2,$5 FROM target WHERE $5::text IS NOT NULL
 ON CONFLICT (owner_id,lower(label)) WHERE deleted_at IS NULL DO UPDATE SET label=metric.label
 RETURNING id,label,deleted_at
 ), existing AS (
 SELECT m.id,m.label,m.deleted_at FROM metric m CROSS JOIN target t
 WHERE ($4::uuid IS NOT NULL AND m.id=$4 AND m.owner_id=$2 AND m.deleted_at IS NULL)
 OR ($4 IS NULL AND $5 IS NULL AND m.id=t.metric_id) FOR SHARE OF m
 ), unit AS (SELECT * FROM typed UNION ALL SELECT * FROM existing),
 requested AS (
   SELECT label,position FROM jsonb_array_elements_text($8::jsonb) WITH ORDINALITY AS labels(label,position)
 ), registered AS (
   INSERT INTO fridge_category(fridge_id,label)
   SELECT $1,r.label FROM requested r CROSS JOIN unit ORDER BY lower(r.label)
   ON CONFLICT (fridge_id,lower(label)) DO UPDATE SET label=fridge_category.label
   RETURNING label
 ), choices AS (
   SELECT c.label,r.position FROM registered c JOIN requested r ON lower(c.label)=lower(r.label)
 ), saved AS (${write})
 SELECT ${itemFields} FROM saved i JOIN unit m ON i.metric_id=m.id`,
      [
        fridge,
        user,
        id ?? null,
        metricId ?? null,
        newMetricLabel ?? null,
        input.name ?? null,
        amount?.toString() ?? null,
        categories ? JSON.stringify(categories) : null,
        expirationDate ?? null,
      ],
    );
    if (!saved) throw new NotFoundException();
    return saved;
  }

  @Delete('fridges/:fridge/items/:id')
  async remove(
    @Req() user: Viewer,
    @Param('fridge', ParseUUIDPipe) fridge: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const [removed] = await this.db.query(
      `DELETE FROM item i USING fridge_member m
 WHERE i.fridge_id=m.fridge_id AND m.user_id=$1 AND i.fridge_id=$2 AND i.id=$3 RETURNING i.id`,
      [user.userId, fridge, id],
    );
    if (!removed) throw new NotFoundException();
    return removed;
  }
}
