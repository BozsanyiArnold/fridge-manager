import { NestFactory } from '@nestjs/core';
import { vi } from 'vitest';

const env = vi.hoisted(() => ({ exists: vi.fn(), load: vi.fn() }));
vi.mock('node:fs', async (original) => ({
  ...(await original<typeof import('node:fs')>()),
  existsSync: env.exists,
}));
vi.mock('node:process', async (original) => ({
  ...(await original<typeof import('node:process')>()),
  loadEnvFile: env.load,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it.each([
  [true, '4001', '4001'],
  [false, undefined, 3000],
] as const)(
  'starts Nest with local configuration present=%s',
  async (exists, port, expected) => {
    vi.resetModules();
    vi.stubEnv('PORT', port);
    env.exists.mockReturnValue(exists);
    env.load.mockClear();
    const listen = vi.fn();
    const factory = vi
      .spyOn(NestFactory, 'create')
      .mockResolvedValue({
        listen,
        enableCors: vi.fn(),
        useBodyParser: vi.fn(),
        set: vi.fn(),
      } as unknown as Awaited<ReturnType<typeof NestFactory.create>>);
    await import('../src/main.js');
    expect(factory).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'AppModule' }),
    );
    expect(listen).toHaveBeenCalledWith(expected, '0.0.0.0');
    if (exists)
      expect(env.load).toHaveBeenCalledWith(
        expect.stringMatching(/\.env\.local$/),
      );
    else expect(env.load).not.toHaveBeenCalled();
  },
);
