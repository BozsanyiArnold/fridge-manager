<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. To connect it, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

## Backend container for Cloud Run

The [Backend container workflow](../.github/workflows/backend-image.yml) builds the Linux AMD64 image on a GitHub-hosted runner for backend pull requests, relevant pushes to main and manual runs. The runner uses the repository root as the build context because npm workspaces share a lockfile. The Dockerfile-specific ignore file limits the context to manifests, build configuration and API source.

The smoke test checks the root endpoint on a non-default port. Pull requests only build and test. Relevant pushes to main publish the tested image to `europe-west3-docker.pkg.dev/fridge-manager-backend/fridge-manager/fridge-manager-backend` tagged with the full source commit SHA. Copy the image URL from the workflow summary into Cloud Run. Publishing does not change a running service.

### Independent branch builds

After merging the workflow files into main, open GitHub Actions and select **Run workflow**. Leave **Use workflow from** on **main** for both workflows. Enter the desired branch name in **source_branch**, for example `feature/login`. The branch must contain the relevant build files, including backend/Dockerfile for API images.

- **Backend container** builds and publishes the selected backend revision. The tag is the source commit, even if the workflow is running from a different commit on main.
- **[Frontend Hosting](../.github/workflows/frontend-hosting.yml)** builds the selected frontend revision. Choose **preview** for a separate seven-day Firebase Hosting URL in the job log. Choose **live** to replace the site at https://fridge-manager-frontend.web.app. Neither workflow triggers the other.

The build jobs have read-only checkout access. Separate publishing jobs use GitHub OIDC and Google Workload Identity Federation restricted to this repository and the respective workflow on main. Firebase uses the Hosting configuration from main. A preview is publicly accessible to anyone with its URL. The current Firebase rewrite serves the SPA only. Connecting /api to the eventual Cloud Run service is a separate deployment step.

### Before enabling the public API

The Hosting workflow sets `VITE_STATIC_HOSTING=true` to send visitors at / to /landing while the API is offline. Preview and live releases first check the built bundle in Chrome using the Firebase Hosting emulator. From the repository root with Chrome and the Firebase CLI installed, run:

```sh
VITE_STATIC_HOSTING=true npm run build -w frontend
firebase emulators:exec --project demo-fridge-manager --only hosting "node frontend/test/hosting.smoke.mjs"
```

[Firebase Hosting forwards only the __session cookie](https://firebase.google.com/docs/hosting/manage-cache#using_cookies) to a Cloud Run rewrite. The API currently issues `__Host-fridge`. A direct rewrite would lose the session on the next request. Before adding an /api/** rewrite ahead of the SPA fallback, change the name to `__session` together in cookie issuance, lookup, clearing and tests. Retain Secure, HttpOnly, SameSite=Lax, Path=/ and no Domain attribute. Existing users will need to sign in again. Alternatively, keep the current name and use a same-origin reverse proxy that preserves it.

Before switching off static mode, verify through the public host using a test account:

1. Sign in and confirm /api/auth/me returns JSON for the correct account.
2. Reload /fridges and reopen / with static mode off in a preview. Both should restore the account without renewing the deadline.
3. Sign out and confirm the cookie clears, /api/auth/me returns 401 and reloading /fridges redirects to /login.

Update the smoke check for the integrated preview to expect an anonymous session check followed by /landing.

For deployment, supply DATABASE_URL and JWT_SECRET through Secret Manager and set APP_ORIGIN to the exact frontend origin. Route /api through the same public origin as the frontend. Configure TRUSTED_PROXIES only for trusted ingress addresses. Cloud Run injects PORT. The app binds to 0.0.0.0 and defaults to 8080 inside the image. See the [Cloud Run container contract](https://cloud.google.com/run/docs/container-contract) and [session configuration](../docs/flows/login.md).
