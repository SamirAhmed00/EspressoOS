import cappuccino from "@/assets/menu/cappuccino.webp";
import icedLatte from "@/assets/menu/iced-latte.webp";
import croissant from "@/assets/menu/croissant.webp";
import cheesecake from "@/assets/menu/cheesecake.webp";
import turkish from "@/assets/menu/turkish-coffee.webp";
import club from "@/assets/menu/club-sandwich.webp";
import lemonade from "@/assets/menu/mint-lemonade.webp";
import molten from "@/assets/menu/molten-cake.webp";
import espresso from "@/assets/menu/espresso.webp";
import v60 from "@/assets/menu/v60.webp";
import hibiscus from "@/assets/menu/hibiscus.webp";
import matcha from "@/assets/menu/matcha.webp";

export const PRODUCT_IMAGES: Record<string, string> = {
  cappuccino,
  "iced-latte": icedLatte,
  croissant,
  cheesecake,
  "turkish-coffee": turkish,
  "club-sandwich": club,
  "mint-lemonade": lemonade,
  "molten-cake": molten,
  espresso,
  v60,
  hibiscus,
  matcha,
};

export const IMAGE_KEYS = Object.keys(PRODUCT_IMAGES);

export function productImage(key: string | undefined) {
  if (!key) return undefined;
  if (key.startsWith("data:") || key.startsWith("http")) return key;
  return PRODUCT_IMAGES[key];
}
