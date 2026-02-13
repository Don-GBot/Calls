// Hyperliquid price feed — no auth, no rate limits

const HL_API = "https://api.hyperliquid.xyz/info";

// Top 50 coins by typical OI — good liquidity, real volume
const TOP_COINS = [
  "BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "AVAX", "LINK", "DOT", "MATIC",
  "UNI", "NEAR", "APT", "OP", "ARB", "SUI", "SEI", "TIA", "JUP", "WIF",
  "PEPE", "BONK", "INJ", "FTM", "ATOM", "FIL", "LTC", "BCH", "ETC", "MKR",
  "AAVE", "STX", "RNDR", "IMX", "PYTH", "JTO", "ORDI", "TRX", "HBAR", "ALGO",
  "XLM", "VET", "RUNE", "ENS", "CRV", "SNX", "PENDLE", "W", "STRK", "ZRO"
];

export interface PriceData {
  [coin: string]: string; // mid price as string
}

export async function getAllPrices(): Promise<PriceData> {
  const res = await fetch(HL_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "allMids" }),
  });

  if (!res.ok) throw new Error(`HL API error: ${res.status}`);
  return res.json() as Promise<PriceData>;
}

export function getRandomCoin(): string {
  return TOP_COINS[Math.floor(Math.random() * TOP_COINS.length)];
}

export async function getPrice(coin: string): Promise<number> {
  const prices = await getAllPrices();
  const price = prices[coin];
  if (!price) throw new Error(`No price for ${coin}`);
  return parseFloat(price);
}

export function formatPrice(price: number): string {
  if (price >= 1000) return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (price >= 1) return price.toFixed(4);
  if (price >= 0.001) return price.toFixed(6);
  return price.toFixed(8);
}
