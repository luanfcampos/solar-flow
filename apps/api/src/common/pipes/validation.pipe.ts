/**
 * Global validation pipe.
 * Uses class-validator and class-transformer with whitelist enabled.
 * Strips non-whitelisted properties and rejects extra fields.
 */

import type { PipeTransform, ArgumentMetadata, Type } from "@nestjs/common";
import { Injectable, BadRequestException } from "@nestjs/common";
import { plainToClass } from "class-transformer";
import { validate } from "class-validator";

@Injectable()
export class ValidationPipe implements PipeTransform<unknown> {
  async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<Record<string, unknown>> {
    if (!value || metadata.metatype === undefined) {
      return value as Record<string, unknown>;
    }

    const { metatype } = metadata as { metatype: Type<unknown> };

    // Skip validation for native JS types
    const types = [String, Boolean, Number, Array, Object];
    if (
      types.includes(
        metatype as unknown as (typeof String | typeof Number | typeof Boolean | typeof Array | typeof Object),
      )
    ) {
      return value as Record<string, unknown>;
    }

    const object = plainToClass(metatype, value) as Record<string, unknown>;
    const errors = await validate(object, {
      whitelist: true, // Strip properties without decorators
      forbidNonWhitelisted: true, // Reject extra fields
      forbidUnknownValues: true, // Reject unknown enum values
    });

    if (errors.length > 0) {
      const messages = errors.flatMap((err) => {
        if (err.constraints) {
          return Object.values(err.constraints);
        }
        return [`Invalid value for ${err.property}`];
      });

      throw new BadRequestException({
        statusCode: 400,
        error: "Bad Request",
        message: messages,
        timestamp: new Date().toISOString(),
      });
    }

    return object;
  }
}