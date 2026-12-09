export const MAX_USER_IMAGE_SIZE_MB = 5;
export const MAX_USER_IMAGE_SIZE_BYTES = MAX_USER_IMAGE_SIZE_MB * 1024 * 1024;
export const ALLOWED_USER_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];
export const ALLOWED_USER_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

export function validateUserImageFile(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: "No file selected." };
  }

  const mime = (file.type || "").toLowerCase();
  if (!ALLOWED_USER_IMAGE_MIME_TYPES.includes(mime)) {
    return {
      valid: false,
      error: `"${file.name}" is not a supported image format. Please upload JPG, PNG, or WebP.`,
    };
  }

  if (file.size > MAX_USER_IMAGE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `"${file.name}" (${sizeMb}MB) exceeds the ${MAX_USER_IMAGE_SIZE_MB}MB image size limit.`,
    };
  }

  return { valid: true };
}
