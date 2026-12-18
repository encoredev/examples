import { isUtf8 } from "node:buffer";
import { createHash } from "node:crypto";
import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { db, notes, uploaded } from "./notes.js";

@Controller("{{name}}/notes")
class NotesController {
  @Post()
  @HttpCode(202)
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 64 * 1024, files: 1, fields: 0 },
    }),
  )
  async upload(@UploadedFile() file?: { buffer: Buffer; mimetype: string }) {
    if (!file?.buffer.length || file.mimetype !== "text/plain" || !isUtf8(file.buffer)) {
      throw new BadRequestException("Upload a nonempty UTF-8 text file");
    }
    const digest = createHash("sha256").update(file.buffer).digest("hex");
    await notes.upload(digest, file.buffer, { contentType: "text/plain" });
    await uploaded.publish({ digest });
    return { digest };
  }

  @Get(":digest")
  async count(@Param("digest") digest: string) {
    const row = await db.queryRow<{ words: number }>`
      SELECT words FROM note_counts WHERE digest = ${digest}`;
    if (!row) throw new NotFoundException();
    return row;
  }
}

@Module({ controllers: [NotesController] })
export class AppModule {}
