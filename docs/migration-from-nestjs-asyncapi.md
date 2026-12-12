# Migrating from `nestjs-asyncapi`

This guide ports an application from
[`nestjs-asyncapi`](https://github.com/flamewow/nestjs-asyncapi) (the de-facto
AsyncAPI **2.x** generator for NestJS) to `@nest-native/asyncapi` (AsyncAPI
**3.0** native). It is validated end-to-end: the
[`sample/05-migration-nestjs-asyncapi`](../sample/05-migration-nestjs-asyncapi)
sample is the `nestjs-asyncapi` "felines" example app ported to this package, and
its smoke test asserts the migrated document reproduces the original's channels,
operations, polymorphic payload, and server, then validates it with the official
`@asyncapi/parser`.

## Which `nestjs-asyncapi` you are on

`nestjs-asyncapi` has two majors, and the porting work differs:

- **1.x** emits AsyncAPI **2.x** and uses `@AsyncApiPub` / `@AsyncApiSub`.
  Moving to `@nest-native/asyncapi` is also a move to AsyncAPI 3.0, so read
  [the conceptual change](#the-one-conceptual-change-channels-and-operations)
  first.
- **2.x** (2.0.0, May 2026) emits AsyncAPI **3.0** and renamed the decorators
  to `@AsyncApiSend` / `@AsyncApiReceive`. The document model is already the
  same; what changes is where channels, servers and messages are declared.

`npm ls nestjs-asyncapi` tells you which one you have.

## Before you migrate

Both packages document `@nestjs/microservices` handlers from `@nestjs/swagger`
DTOs and serve a viewer plus JSON and YAML routes. They differ in these ways:

| | `nestjs-asyncapi` 2.x | `@nest-native/asyncapi` |
| --- | --- | --- |
| Channel declared | on every method decorator | once per class, `@AsyncApiChannel` |
| Servers and security schemes | document builder | `@AsyncApiServer` on the class; security schemes are added to the returned document (no helper) |
| WebSocket gateways (`@SubscribeMessage`) | documented automatically | not discovered; see [What does not carry over](#what-does-not-carry-over) |
| Zod payload schemas | no | yes, through `z.toJSONSchema()` |
| Bindings | Kafka, AMQP | Kafka, NATS, MQTT, AMQP |
| Runtime dependencies | bundles `@asyncapi/generator` | none (`"dependencies": {}`) |
| Validation in its own CI | not stated | every sample's document must pass `@asyncapi/parser` |
| Node / NestJS | Node `>=20`; NestJS 9 to 12 | Node `>=22` (`>=22.12` with NestJS 12); NestJS 11 and 12 |

If your application documents WebSocket gateways, or still runs on NestJS 10
or Node 20, stay on `nestjs-asyncapi` 2.x.

## The one conceptual change: channels and operations

This applies when you come from 1.x. On 2.x you already have it, and only the
placement differs.

AsyncAPI **2.x** nests a direction (`publish` / `subscribe`) *inside* a channel,
and `nestjs-asyncapi` 1.x mirrors that: each method stacks `@AsyncApiPub` /
`@AsyncApiSub`, and every decorator repeats its own `{ channel, message }`.

AsyncAPI **3.0** splits the model in two:

- a **channel** is just an address (a topic, queue, or `@EventPattern` string),
  with no direction;
- an **operation** is a `send` or `receive` action that *references* a channel.

In `@nest-native/asyncapi` the channel is declared **once**, at the class level,
and each method declares **one operation**: `@AsyncApiPub` for `send`,
`@AsyncApiSub` for `receive`.

## Decorator and API mapping

| `nestjs-asyncapi` 1.x | `nestjs-asyncapi` 2.x | `@nest-native/asyncapi` |
| --- | --- | --- |
| `@AsyncApiPub({ channel, message })`: the app sends | `@AsyncApiSend({ channel, message })` | class-level `@AsyncApiChannel('channel')` + method-level `@AsyncApiPub()` + `@AsyncApiMessage(Dto)` |
| `@AsyncApiSub({ channel, message })`: the app receives | `@AsyncApiReceive({ channel, message })` | class-level `@AsyncApiChannel('channel')` + method-level `@AsyncApiSub()` + `@AsyncApiMessage(Dto)` |
| `message: { payload: Dto }` | same | `@AsyncApiMessage(Dto, { name, summary, ... })` |
| `message: { headers: Dto }` | same | `@AsyncApiHeaders(Dto)` |
| `message: [{ payload: A }, { payload: B }]` | same | one `@AsyncApiMessage` whose DTO carries an `@ApiProperty({ oneOf: [...] })` payload (see [Polymorphic payloads](#polymorphic-payloads)) |
| `bindings` on the decorator | same | `bindings` on `@AsyncApiChannel`, `@AsyncApiPub` / `@AsyncApiSub` and `@AsyncApiServer` |
| `new AsyncApiDocumentBuilder().setTitle(...).setVersion(...).build()` | same | a plain object passed to `getAsyncApiDocument(app, { title, version, ... })`, or set once in `AsyncApiModule.forRoot({ defaultInfo })` |
| `.addServers([{ name, server }])` (`url`) | `.addServer(name, { host, protocol })` | class-level `@AsyncApiServer(name, host, protocol, options)` |
| `.setDefaultContentType(...)` | same | `contentType` per `@AsyncApiMessage`; the default is `application/json` |
| `.addSecurity(...)`, `.addBearerAuth(...)` and friends | same | no helper: add `components.securitySchemes` to the document `getAsyncApiDocument` returns, before `setup` |
| `extraModels: [A, B]` on `createDocument` | same | `@ApiExtraModels(A, B)` on the DTO (standard `@nestjs/swagger`) |
| `AsyncApiModule.createDocument(app, options, { include, extraModels })` | `AsyncApiModule.createDocument(app, options)` | `getAsyncApiDocument(app, config)`: discovery walks every module; there is no `include` |
| `@AsyncApiService()` on a non-controller class | same | not needed: any provider or controller with AsyncAPI decorators is discovered |
| `await AsyncApiModule.setup(path, app, document)` | same | `AsyncApiModule.setup(path, app, document, options)` (synchronous) |

### `forRoot` is new, not a replacement

`nestjs-asyncapi` has no root module; you call `createDocument` at bootstrap.
`@nest-native/asyncapi` keeps that flow (`getAsyncApiDocument` +
`AsyncApiModule.setup`) and adds `AsyncApiModule.forRoot()` /
`forRootAsync()` for configuration shared across documents. Its `defaultInfo`
(title, version, description, terms of service, contact, license) applies to
every `getAsyncApiDocument` call, and a field the call sets wins over it.

## Step-by-step

### 1. Swap the dependency

```bash
npm rm nestjs-asyncapi
npm i @nest-native/asyncapi
# peers you almost certainly already have:
npm i @nestjs/common @nestjs/core reflect-metadata rxjs
# optional peers, installed only for what you use:
npm i @nestjs/swagger          # class-validator / @ApiProperty DTO schemas
npm i @asyncapi/parser         # validate the generated document in tests/CI
```

The published package keeps `"dependencies": {}`; you install only the
ecosystems you actually use.

### 2. Lift the channel up, split the operations

Before (`nestjs-asyncapi` 2.x, a microservice controller; on 1.x the two
decorators are `@AsyncApiPub` and `@AsyncApiSub`):

```ts
@Controller()
export class FelinesController {
  @AsyncApiSend({ channel: 'ms/create/feline', message: { payload: CreateFelineDto } })
  @AsyncApiReceive({ channel: 'ms/create/feline', message: { payload: FelineRto } })
  @EventPattern('ms/create/feline')
  async createFeline(dto: CreateFelineDto) { /* ... */ }
}
```

After (`@nest-native/asyncapi`):

```ts
@Controller()
@AsyncApiChannel('ms/create/feline', { title: 'Create feline' })
export class CreateFelineController {
  @AsyncApiPub({ operationId: 'publishCreateFeline' })
  @AsyncApiMessage(FelineEventDto, { name: 'FelineEvent' })
  publishCreateFeline(): void {}

  @AsyncApiSub({ operationId: 'onCreateFeline' })
  @AsyncApiMessage(FelineEventDto, { name: 'FelineEvent' })
  @EventPattern('ms/create/feline')
  handleCreateFeline(event: FelineEventDto): void { /* ... */ }
}
```

The `@EventPattern` (and `@MessagePattern`, `@SubscribeMessage`, …) transport
decorators are untouched — `@nest-native/asyncapi` **documents** the handler and
never takes over its transport.

> **Channel ids with slashes just work.** Microservice channels mirror the
> `@EventPattern` string (`ms/create/feline`), which contains `/`. The generator
> JSON-Pointer-escapes each reference segment (`/` → `~1`, per RFC 6901), so the
> emitted `$ref`s resolve and pass `@asyncapi/parser`. No renaming required.

### 3. Replace the document builder

Before (1.x; on 2.x `addServers([...])` is `addServer(name, { host, protocol })`):

```ts
const options = new AsyncApiDocumentBuilder()
  .setTitle('Feline')
  .setVersion('1.0')
  .setDefaultContentType('application/json')
  .addServers([{ name: 'europe', server: asyncApiServer }])
  .build();

return AsyncApiModule.createDocument(app, options, {
  include: [FelinesModule],
  extraModels: [Cat, Lion, Tiger, Feline],
});
```

After:

```ts
// Servers move onto the handler as @AsyncApiServer(...) (see step 4).
// extraModels move onto the DTO as @ApiExtraModels(...) (see Polymorphic payloads).
return getAsyncApiDocument(app, {
  title: 'Feline',
  version: '1.0.0',
  description: 'Feline events.',
});
```

### 4. Move servers onto the handler

The builder's `addServers` becomes the repeatable class-level `@AsyncApiServer`
decorator, which carries the transport identity (`protocol`) and connection
metadata (`bindings`):

```ts
@Controller()
@AsyncApiServer('felines-broker', 'tcp://localhost:4001', 'tcp', {
  title: 'Felines microservice',
})
@AsyncApiChannel('ms/create/feline')
export class CreateFelineController { /* ... */ }
```

### 5. Serve the docs (unchanged in shape)

```ts
const app = await NestFactory.create(AppModule);
const document = getAsyncApiDocument(app, { title: 'Feline', version: '1.0.0' });
AsyncApiModule.setup('async-api', app, document, { title: 'Feline — AsyncAPI' });
await app.listen(4001);
```

`AsyncApiModule.setup` mounts the viewer at the path plus the raw JSON and YAML
at `${path}-json` / `${path}-yaml`, the same three routes `nestjs-asyncapi`
registers. It is synchronous here; `await`ing it still compiles, so dropping the
`await` is optional.

## Polymorphic payloads

The `nestjs-asyncapi` sample documents a polymorphic `Feline` payload — a `oneOf`
of `Cat` / `Lion` / `Tiger` — and registers the concrete classes through the
builder's `extraModels`. `@nest-native/asyncapi` reuses the **same**
`@nestjs/swagger` schema chain, so the migration is two standard `@nestjs/swagger`
decorators:

```ts
@ApiExtraModels(Cat, Lion, Tiger)
export class FelineEventDto {
  @ApiProperty({
    oneOf: [
      { $ref: getSchemaPath(Cat) },
      { $ref: getSchemaPath(Lion) },
      { $ref: getSchemaPath(Tiger) },
    ],
  })
  payload!: Feline;
}
```

`@ApiExtraModels(...)` is the per-DTO equivalent of the builder's `extraModels`:
it tells the `@nestjs/swagger` chain to emit `Cat`, `Lion`, and `Tiger` into
`components.schemas` so the `getSchemaPath(...)` references resolve. Without it,
`oneOf` references to classes that are not otherwise reachable are dangling — the
same gotcha existed in 2.x, which is exactly why the original sample passed
`extraModels`.

## What does not carry over

- **AsyncAPI 2.x output.** `@nest-native/asyncapi` emits 3.0 only. A tool that
  still reads 2.x documents needs upgrading along with the generator.
- **WebSocket gateways.** `nestjs-asyncapi` discovers `@WebSocketGateway`
  classes and their `@SubscribeMessage` handlers. This package does not
  discover gateways: decorate the gateway class like any other, with its message
  name as the channel and the payload DTO on each method, exactly as above.
- **Security scheme helpers.** There is no `addBearerAuth` and friends; add the
  schemes to `components.securitySchemes` on the generated document.
- **`include` filtering.** Discovery walks every module in the running
  application. Structure your modules so only the intended handlers carry AsyncAPI
  decorators; undecorated providers and controllers contribute nothing.

## Validate the result

Treat a generated document as correct only when it passes the official parser —
the same bar this package holds itself to:

```ts
import { Parser } from '@asyncapi/parser';

const { diagnostics } = await new Parser().parse(
  JSON.parse(JSON.stringify(document)),
);
const errors = diagnostics.filter((d) => d.severity === 0);
if (errors.length > 0) {
  throw new Error(errors.map((d) => d.message).join('\n'));
}
```

The ported sample's
[`scripts/smoke.ts`](../sample/05-migration-nestjs-asyncapi/scripts/smoke.ts)
does exactly this, and CI runs it on every change.
