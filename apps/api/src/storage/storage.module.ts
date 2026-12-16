import { Module } from '@nestjs/common';

import { OBJECT_STORAGE, type ObjectStorage, UnconfiguredObjectStorage } from './object-storage.js';
import { R2ObjectStorage, type R2Options } from './r2-object-storage.js';
import { readStorageOptions } from './storage.options.js';

export function createObjectStorage(options: R2Options | null): ObjectStorage {
  return options ? new R2ObjectStorage(options) : new UnconfiguredObjectStorage();
}

/**
 * The only module with R2 credentials (#118). Others inject OBJECT_STORAGE;
 * tests replace it with InMemoryObjectStorage.
 */
@Module({
  providers: [
    { provide: OBJECT_STORAGE, useFactory: () => createObjectStorage(readStorageOptions()) },
  ],
  exports: [OBJECT_STORAGE],
})
export class StorageModule {}
