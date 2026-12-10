import { Module } from '@nestjs/common';

/**
 * Puzzel ticket integration. Being rebuilt on Puzzel's HTTP endpoints
 * (docs/PUZZEL-API.md); the parsers and the HTTP reader in this folder are
 * the base. Kept as an empty module so AppModule does not need to change.
 */
@Module({})
export class PuzzleModule {}
