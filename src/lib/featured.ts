/**
 * "Featured on" strip for the waitlist page. Hidden while this list is empty.
 * Only add places that actually featured or listed Gone Shipping, and link to that page.
 * Drop logo files in /public/featured/ (SVG or PNG, monochrome works best).
 */
export interface Feature {
  name: string;
  href: string;
  logo: string; // e.g. "/featured/product-hunt.svg"
}

export const FEATURED: Feature[] = [];
