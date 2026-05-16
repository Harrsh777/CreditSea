import { randomUUID } from "crypto";
import path from "path";
import {
  getSupabaseClient,
  SUPABASE_STORAGE_BUCKET,
} from "../config/supabase";

const sanitizeFilename = (name: string): string =>
  name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);

export const uploadToSupabase = async (
  buffer: Buffer,
  options: {
    borrowerId: string;
    originalName: string;
    mimeType: string;
  }
): Promise<{ fileUrl: string; storagePath: string }> => {
  const supabase = getSupabaseClient();
  const ext = path.extname(options.originalName) || "";
  const storagePath = `${options.borrowerId}/${randomUUID()}${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, buffer, {
      contentType: options.mimeType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Supabase upload failed: ${uploadError.message}`);
  }

  const { data: publicData } = supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .getPublicUrl(storagePath);

  return {
    fileUrl: publicData.publicUrl,
    storagePath,
  };
};
