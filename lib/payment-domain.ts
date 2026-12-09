function toMinorUnits(value: string): bigint {
  const match = /^(-?)(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) throw new RangeError("Invalid monetary value.");

  const fraction = BigInt((match[3] ?? "").padEnd(2, "0"));
  const magnitude = BigInt(match[2]) * BigInt(100) + fraction;
  return match[1] === "-" ? -magnitude : magnitude;
}

function fromMinorUnits(value: bigint): string {
  const negative = value < BigInt(0);
  const magnitude = negative ? -value : value;
  const whole = magnitude / BigInt(100);
  const fraction = String(magnitude % BigInt(100)).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

export function calculatePaymentBalance(
  billAmount: string,
  activePaymentAmount: string,
): string {
  return fromMinorUnits(
    toMinorUnits(billAmount) - toMinorUnits(activePaymentAmount),
  );
}

export function paymentAmountMatchesBill(
  amountPaid: string,
  billAmount: string,
): boolean {
  return toMinorUnits(amountPaid) === toMinorUnits(billAmount);
}

export function formatPaymentMoney(value: string, locale: string): string {
  const minorUnits = toMinorUnits(value);
  const negative = minorUnits < BigInt(0);
  const absolute = negative ? -minorUnits : minorUnits;
  const whole = absolute / BigInt(100);
  const fraction = Number(absolute % BigInt(100));
  const currency = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const zeroNegative = negative && whole === BigInt(0);
  const parts = currency.formatToParts(
    zeroNegative ? -BigInt(1) : negative ? -whole : whole,
  );
  const localizedZero = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    useGrouping: false,
  }).format(0);
  const localizedFraction = new Intl.NumberFormat(locale, {
    minimumIntegerDigits: 2,
    maximumFractionDigits: 0,
    useGrouping: false,
  }).format(fraction);

  return parts
    .map((part) => {
      if (part.type === "fraction") return localizedFraction;
      if (zeroNegative && part.type === "integer") return localizedZero;
      return part.value;
    })
    .join("");
}
