import type { ProductOptionDto, ProductVariantDto } from '@ehans/shared';

const HEX = /^#[0-9a-f]{3,8}$/i;

/** One option value: a button, a colour swatch or a variant picture (as on the product page). */
export interface LandingOptionValue {
  value: string;
  /** "#rrggbb" when the option shows colours (product form "Show on the product page as") */
  color: string | null;
  /** the first variant picture with this value when the option shows images */
  image: string | null;
}

/** The product's options with each value's look (used by both landing order forms). */
export function landingOptions(
  options: ProductOptionDto[],
  variants: ProductVariantDto[],
): LandingOptionValue[][] {
  return options.map((o, i) =>
    o.values.map((value) => {
      const swatch = o.display === 'color' ? (o.swatches?.[value] ?? null) : null;
      return {
        value,
        color: swatch && HEX.test(swatch) ? swatch : null,
        image:
          o.display === 'image'
            ? (variants.find((v) => v.options[i] === value && v.imageUrl)?.imageUrl ?? null)
            : null,
      };
    }),
  );
}

/** A chip: the variant a click picks (that combination, else the first in stock with the value). */
export interface LandingOptionChip extends LandingOptionValue {
  target: string | null;
  on: boolean;
}

export function optionChips(
  values: LandingOptionValue[],
  index: number,
  variants: Pick<ProductVariantDto, 'id' | 'options' | 'stock'>[],
  current: Pick<ProductVariantDto, 'options'> | null,
): LandingOptionChip[] {
  const picked = current?.options ?? variants[0]?.options ?? [];
  return values.map((x) => {
    const want = [...picked];
    want[index] = x.value;
    const exact = variants.find((v) => v.options.every((y, k) => y === want[k]));
    const target =
      exact && exact.stock > 0
        ? exact
        : variants.find((v) => v.options[index] === x.value && v.stock > 0);
    return { ...x, target: target?.id ?? null, on: picked[index] === x.value };
  });
}
