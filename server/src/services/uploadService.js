import fs from "fs";
import path from "path";
import multer from "multer";

const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadDir),
  filename: (_, file, cb) => {
    const cleanName = file.originalname.replace(/\s+/g, "-");
    cb(null, `${Date.now()}-${cleanName}`);
  }
});

export const upload = multer({
  storage,
  limits: {
    fileSize: Number(process.env.MAX_UPLOAD_SIZE || 10 * 1024 * 1024)
  }
});

export function buildAttachment(file, req) {
  if (!file) {
    return null;
  }

  const baseUrl = process.env.SERVER_URL || `${req.protocol}://${req.get("host")}`;

  return {
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    url: `${baseUrl}/uploads/${file.filename}`
  };
}
