# API modules

Each bounded context lives in `src/modules/<module>/`. The module shape, request flow and boundary rules are in the root [`CLAUDE.md`](../../../../CLAUDE.md#backend-structure-appsapi). What each module owns is in [`docs/architecture.md`](../../../../docs/architecture.md#modules).

`_stub.ts` builds the `501` router used by deferred modules (currently `social`).
