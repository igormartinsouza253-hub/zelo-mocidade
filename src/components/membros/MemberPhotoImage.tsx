import type { ImgHTMLAttributes } from "react";
import { useMemberPhotoUrl } from "@/lib/storagePhotos";

type MemberPhotoImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src?: string | null;
};

/** Plain <img> that swaps a member photo public URL for a signed URL. */
export function MemberPhotoImage({ src, alt, ...props }: MemberPhotoImageProps) {
  const resolvedUrl = useMemberPhotoUrl(src);

  if (!resolvedUrl) return null;

  return <img src={resolvedUrl} alt={alt ?? ""} {...props} />;
}
