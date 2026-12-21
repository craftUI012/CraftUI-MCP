// Stands in for `next/image`: a plain <img> with the attributes Next writes
// (width, height, loading, decoding, fetchpriority, sizes), so copied craftUI
// components render the same element. No image optimisation: craftUI's
// images are already sized AVIF on R2.

import { forwardRef } from "react";

interface StaticImage {
  src: string;
  width: number;
  height: number;
}

interface NextImageProps
  extends Omit<
    React.ImgHTMLAttributes<HTMLImageElement>,
    "src" | "width" | "height" | "loading"
  > {
  src: string | StaticImage;
  alt: string;
  width?: number | `${number}`;
  height?: number | `${number}`;
  fill?: boolean;
  priority?: boolean;
  preload?: boolean;
  loading?: "lazy" | "eager";
  quality?: number;
  placeholder?: string;
  blurDataURL?: string;
  unoptimized?: boolean;
  overrideSrc?: string;
}

const Image = forwardRef<HTMLImageElement, NextImageProps>(
  (
    {
      src,
      width,
      height,
      fill,
      priority,
      preload,
      loading,
      quality: _quality,
      placeholder: _placeholder,
      blurDataURL: _blurDataURL,
      unoptimized: _unoptimized,
      overrideSrc,
      style,
      ...props
    },
    ref
  ) => {
    const isStatic = typeof src === "object";
    const eager = priority || preload;
    return (
      <img
        ref={ref}
        src={overrideSrc ?? (isStatic ? src.src : src)}
        width={fill ? undefined : (width ?? (isStatic ? src.width : undefined))}
        height={
          fill ? undefined : (height ?? (isStatic ? src.height : undefined))
        }
        loading={eager ? "eager" : (loading ?? "lazy")}
        decoding="async"
        fetchPriority={eager ? "high" : undefined}
        style={
          fill
            ? {
                height: "100%",
                inset: 0,
                position: "absolute",
                width: "100%",
                ...style,
              }
            : { color: "transparent", ...style }
        }
        {...props}
      />
    );
  }
);
Image.displayName = "Image";

export default Image;
