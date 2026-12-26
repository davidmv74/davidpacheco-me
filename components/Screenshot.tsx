import { getImageProps } from "next/image";

type Shot = { src: string; width: number; height: number };

/** A screenshot of a project, with a taller crop for phones where the wide one would be too small to read. */
export default function Screenshot({
  wide,
  phone,
  alt,
  caption,
  narrow,
  first,
}: {
  wide: Shot;
  phone?: Shot;
  alt: string;
  caption: string;
  /** For a small window: keep it near its real size. */
  narrow?: boolean;
  /** At the top of the page: load it right away. */
  first?: boolean;
}) {
  const loading = first ? ("eager" as const) : ("lazy" as const);
  const { props: wideProps } = getImageProps({
    ...wide,
    alt,
    loading,
    sizes: narrow ? "(min-width: 28rem) 24rem, 90vw" : "(min-width: 62rem) 60rem, 95vw",
  });
  const phoneProps =
    phone && getImageProps({ ...phone, alt, loading, sizes: "90vw" }).props;

  return (
    <figure
      className={
        narrow
          ? "mx-auto max-w-sm"
          : "relative left-1/2 w-[min(60rem,calc(100vw-2.5rem))] -translate-x-1/2"
      }
    >
      <picture>
        {phoneProps && phone && (
          <source
            media="(max-width: 639px)"
            srcSet={phoneProps.srcSet}
            sizes={phoneProps.sizes}
            width={phone.width}
            height={phone.height}
          />
        )}
        <img
          {...wideProps}
          alt={alt}
          className="h-auto w-full rounded-lg border border-hairline"
        />
      </picture>
      <figcaption className="mx-auto mt-3 max-w-[39.5rem] text-base leading-relaxed text-muted">
        {caption}
      </figcaption>
    </figure>
  );
}
