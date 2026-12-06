import { INestApplicationContext } from '@nestjs/common';
import { AsyncApiDocument, getAsyncApiDocument } from '@nest-native/asyncapi';

/**
 * Build the AsyncAPI 3.0 document for the `forRootAsync` sample.
 *
 * The document title and version are not hard-coded here: `getAsyncApiDocument`
 * reads them from the `defaultInfo` that `AsyncApiModule.forRootAsync` resolved
 * through the `ConfigService` factory. Only the description is set here, and an
 * explicit field like it wins over the module's `defaultInfo`.
 */
export function createAsyncApiDocument(
  app: INestApplicationContext,
): AsyncApiDocument {
  return getAsyncApiDocument(app, {
    description: 'Notification events documented with async-resolved config.',
  });
}
