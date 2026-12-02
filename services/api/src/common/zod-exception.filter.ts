import { ArgumentsHost, Catch, ExceptionFilter } from "@nestjs/common";
import { ZodError } from "zod";

/**
 * Converts a Zod validation error into a 400 response.
 * Without this, an uncaught ZodError reaches Nest as an unknown error and the
 * client receives a 500 "Internal server error" instead of the field details.
 */
@Catch(ZodError)
export class ZodExceptionFilter implements ExceptionFilter {
  catch(exception: ZodError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    const message = exception.issues.map((issue) => {
      const path = issue.path.join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    });

    response.status(400).json({
      statusCode: 400,
      error: "Bad Request",
      message: message.length === 1 ? message[0] : message,
      issues: exception.issues,
    });
  }
}
