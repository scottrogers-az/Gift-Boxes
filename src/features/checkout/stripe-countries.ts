import type { ShippingZone } from "@/features/shipping/types";
import { REST_OF_WORLD_CODE } from "@/features/shipping/rates";

// Countries Stripe Checkout accepts in shipping_address_collection.allowed_countries.
const STRIPE_SHIPPING_COUNTRY_CODES =
  "AC AD AE AF AG AI AL AM AO AQ AR AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MK ML MM MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SZ TA TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VN VU WF WS XK YE YT ZA ZM ZW ZZ";

export const STRIPE_SHIPPING_COUNTRIES: readonly string[] = STRIPE_SHIPPING_COUNTRY_CODES.split(" ");
const SUPPORTED = new Set(STRIPE_SHIPPING_COUNTRIES);

/** Countries the shipping zones cover, limited to what Stripe accepts; "*" means all of them. */
export function allowedShippingCountries(zones: ShippingZone[]): string[] {
  const shippable = zones.filter((z) => z.rates.length > 0);
  if (shippable.some((z) => z.countries.includes(REST_OF_WORLD_CODE))) {
    return STRIPE_SHIPPING_COUNTRIES.filter((c) => c !== "ZZ");
  }
  const codes = new Set(shippable.flatMap((z) => z.countries.map((c) => c.toUpperCase())));
  return STRIPE_SHIPPING_COUNTRIES.filter((c) => codes.has(c) && SUPPORTED.has(c));
}
