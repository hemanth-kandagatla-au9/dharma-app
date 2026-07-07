function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date - start;
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export function getDailyQuote(quotes) {
  const index = dayOfYear(new Date()) % quotes.length;
  return quotes[index];
}
