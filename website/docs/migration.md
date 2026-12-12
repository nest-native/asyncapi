# Migration from `nestjs-asyncapi`

If you are moving from
[`nestjs-asyncapi`](https://github.com/flamewow/nestjs-asyncapi), this page
summarizes the move. The full guide lives in the repository at
[`docs/migration-from-nestjs-asyncapi.md`](https://github.com/nest-native/asyncapi/blob/main/docs/migration-from-nestjs-asyncapi.md)
and is validated end-to-end by
[`sample/05-migration-nestjs-asyncapi`](https://github.com/nest-native/asyncapi/tree/main/sample/05-migration-nestjs-asyncapi),
which ports the `nestjs-asyncapi` "felines" sample app and validates the result
with `@asyncapi/parser`.

## Which Version You Are On

`nestjs-asyncapi` 1.x emits AsyncAPI **2.x** and uses `@AsyncApiPub` /
`@AsyncApiSub`. Its 2.x (May 2026) emits AsyncAPI **3.0** and uses
`@AsyncApiSend` / `@AsyncApiReceive`. From 1.x the move is also a spec upgrade;
from 2.x the model is the same and only the placement of channels, servers and
messages changes. The full guide compares the two packages, including when to
stay: WebSocket gateways, security-scheme helpers, NestJS 10 or Node 20 are
covered there and not here.

## The One Conceptual Change (from 1.x)

AsyncAPI **2.x** nests a direction (`publish` / `subscribe`) inside a channel.
AsyncAPI **3.0** splits the model: a **channel** is just an address with no
direction, and an **operation** is a `send` or `receive` action that references
a channel.

So the channel is declared **once** at the class level with
`@AsyncApiChannel`, and each method declares **one** operation with
`@AsyncApiPub` (`send`) or `@AsyncApiSub` (`receive`).

## Decorator Mapping

| `nestjs-asyncapi` 1.x | `nestjs-asyncapi` 2.x | `@nest-native/asyncapi` |
| --- | --- | --- |
| `@AsyncApiPub({ channel, message })` | `@AsyncApiSend({ channel, message })` | class `@AsyncApiChannel('channel')` + method `@AsyncApiPub()` + `@AsyncApiMessage(Dto)` |
| `@AsyncApiSub({ channel, message })` | `@AsyncApiReceive({ channel, message })` | class `@AsyncApiChannel('channel')` + method `@AsyncApiSub()` + `@AsyncApiMessage(Dto)` |
| `message: { payload: Dto }` | same | `@AsyncApiMessage(Dto, { name, summary, ... })` |
| `message: { headers: Dto }` | same | `@AsyncApiHeaders(Dto)` |
| `message: [{ payload: A }, { payload: B }]` (`oneOf`) | same | one `@AsyncApiMessage` whose DTO carries `@ApiProperty({ oneOf: [...] })` |
| `new AsyncApiDocumentBuilder()...build()` | same | a config object passed to `getAsyncApiDocument(app, { title, version, ... })`, or `forRoot({ defaultInfo })` |
| `.addServers([{ name, server }])` | `.addServer(name, { host, protocol })` | class `@AsyncApiServer(name, host, protocol, options)` |
| `AsyncApiModule.createDocument(app, options, ...)` | same | `getAsyncApiDocument(app, config)` (discovery walks every module) |
| `await AsyncApiModule.setup(path, app, document)` | same | `AsyncApiModule.setup(path, app, document, options)` (synchronous) |

## Transport Decorators Are Untouched

`@EventPattern`, `@MessagePattern`, `@SubscribeMessage`, and other transport
decorators stay exactly as they are. This package documents the handler; it never
takes over its transport.

Channel ids that mirror `@EventPattern` strings (for example `ms/create/feline`)
contain `/`. The generator JSON-Pointer-escapes each reference segment per
RFC 6901, so the emitted `$ref`s resolve and pass `@asyncapi/parser` with no
renaming required.

## `forRoot` Is New

`nestjs-asyncapi` has no root module. `@nest-native/asyncapi` keeps the
`getAsyncApiDocument` + `AsyncApiModule.setup` flow and adds
`AsyncApiModule.forRoot()` / `forRootAsync()` for shared configuration. Its
`defaultInfo` applies to every `getAsyncApiDocument` call, and a field the call
sets wins over it.

## Polymorphic Payloads

A `oneOf` of messages becomes one `@AsyncApiMessage` whose DTO uses the
standard `@nestjs/swagger` `@ApiExtraModels` and `@ApiProperty({ oneOf: [...] })`
decorators, because the generator reuses the same schema chain. The full guide
shows the exact before/after.

For the complete step-by-step port, see the
[in-repo migration guide](https://github.com/nest-native/asyncapi/blob/main/docs/migration-from-nestjs-asyncapi.md).
