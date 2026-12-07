// Where a market trades. Every market carries `venue`; copy and links follow it.
export const VENUES = {
  jupiter: {
    name: "Jupiter",
    host: "jup.ag/prediction",
    home: "https://jup.ag/prediction",
    pay: "USDC · JupUSD",
    payout: "$1 per winning contract",
  },
  world: {
    name: "World",
    host: "world.xyz",
    home: "https://world.xyz",
    pay: "CASH · Phantom",
    payout: "Resolved by Chainlink",
  },
};

export const venueOf = (m) => VENUES[m?.venue] || VENUES.jupiter;
