import { Helmet } from "react-helmet-async";
import { useLocation } from "wouter";
import { getExploreMetadata } from "@shared/explore-catalogue";

interface PageSEOProps {
  title: string;
  description: string;
  path?: string;
  ogImage?: string;
  noIndex?: boolean;
}

const SITE_NAME = "xtraWordinary";
const BASE_URL = "https://xtrawordinary.com";
const DEFAULT_IMAGE = "/og-image.png";

export function PageSEO({ title, description, path, ogImage, noIndex }: PageSEOProps) {
  const [location] = useLocation();
  const cleanPath = (path ?? location).split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const explore = noIndex ? undefined : getExploreMetadata(cleanPath);
  const fullTitle = `${explore?.title ?? title} | ${SITE_NAME}`;
  const resolvedDescription = explore?.description ?? description;
  const url = `${BASE_URL}${explore?.path ?? cleanPath}`;
  const image = `${BASE_URL}${ogImage ?? DEFAULT_IMAGE}`;

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <link rel="canonical" href={url} />
      {noIndex && <meta name="robots" content="noindex" />}
      <meta name="description" content={resolvedDescription} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={resolvedDescription} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={image} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="675" />
      <meta property="og:type" content="website" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={resolvedDescription} />
    </Helmet>
  );
}
