/**
 * Generates platform-optimized Cloudinary aspect-ratio transform URLs
 * when a media asset is hosted on res.cloudinary.com.
 */
export function buildCloudinaryAspectVariants(mediaUrl: string): Record<string, string> {
  const clean = (mediaUrl || "").trim();
  if (!clean) return {};

  if (!clean.includes("res.cloudinary.com") || !clean.includes("/upload/")) {
    return { original: clean };
  }

  const injectTransform = (transform: string) =>
    clean.replace("/upload/", `/upload/${transform}/`);

  return {
    original: clean,
    square_1_1: injectTransform("c_fill,ar_1:1,w_1080,f_auto,q_auto"),
    portrait_4_5: injectTransform("c_fill,ar_4:5,w_1080,f_auto,q_auto"),
    vertical_9_16: injectTransform("c_fill,ar_9:16,w_1080,f_auto,q_auto"),
    landscape_16_9: injectTransform("c_fill,ar_16:9,w_1280,f_auto,q_auto"),
  };
}
