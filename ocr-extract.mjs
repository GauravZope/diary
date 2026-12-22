const multiply = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];
const permute = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];
const bankPrefixes = {
  SBIN: 'State Bank of India', HDFC: 'HDFC Bank', ICIC: 'ICICI Bank', UTIB: 'Axis Bank', KKBK: 'Kotak Mahindra Bank',
  PUNB: 'Punjab National Bank', BARB: 'Bank of Baroda', CNRB: 'Canara Bank', UBIN: 'Union Bank of India', IDIB: 'Indian Bank',
  BKID: 'Bank of India', YESB: 'Yes Bank', INDB: 'IndusInd Bank', IDFB: 'IDFC FIRST Bank', MAHB: 'Bank of Maharashtra',
  IOBA: 'Indian Overseas Bank', CBIN: 'Central Bank of India', UCBA: 'UCO Bank', PSIB: 'Punjab & Sind Bank', FDRL: 'Federal Bank'
};

export function validAadhaar(digits) {
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  let check = 0;
  [...digits].reverse().forEach((digit, index) => { check = multiply[check][permute[index % 8][Number(digit)]]; });
  return check === 0;
}

function validDate(day, month, year, today) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCDate() === day && date.getUTCMonth() === month - 1 && year >= 1900 && date <= today;
}

export function extractFields(text, kind, today = new Date()) {
  const lines = String(text).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const upper = lines.join('\n').toUpperCase();
  const found = [];
  const add = (id, label, value) => { if (value && !found.some(field => field.id === id)) found.push({ id, label, value }); };
  if (kind === 'aadhaar') {
    for (const match of upper.matchAll(/(?<!\d)(\d{4})[ -]?(\d{4})[ -]?(\d{4})(?![ -]?\d)/g)) {
      const digits = match.slice(1).join('');
      if (validAadhaar(digits)) { add('aadhaar', 'Aadhaar number', digits); break; }
    }
    for (const match of upper.matchAll(/(?<!\d)(\d{2})[/.-](\d{2})[/.-](\d{4})(?!\d)/g)) {
      const [day, month, year] = match.slice(1).map(Number);
      if (validDate(day, month, year, today)) { add('dob', 'Date of birth', `${match[1]}/${match[2]}/${match[3]}`); break; }
    }
    const gender = upper.match(/\b(FEMALE|MALE|TRANSGENDER)\b/);
    if (gender) add('gender', 'Gender', { FEMALE: 'Female', MALE: 'Male', TRANSGENDER: 'Other' }[gender[1]]);
    const dobLine = lines.findIndex(line => /DOB|BIRTH|YEAR OF/i.test(line));
    const name = lines.slice(0, dobLine > 0 ? dobLine : lines.length).reverse()
      .find(line => /^[A-Za-z][A-Za-z .']{2,48}$/.test(line) && line.trim().split(/\s+/).length >= 2 && !/GOVERNMENT|INDIA|AADHAAR|UNIQUE|AUTHORITY|FATHER|ADDRESS/i.test(line));
    if (name) add('full-name', 'Full name', name.replace(/\s+/g, ' ').trim());
    const pan = upper.match(/\b([A-Z]{5}\d{4}[A-Z])\b/);
    if (pan) add('pan', 'PAN card number', pan[1]);
  }
  if (kind === 'bank') {
    const ifsc = upper.match(/\b([A-Z]{4})[0O]([A-Z0-9]{6})\b/);
    if (ifsc) {
      add('ifsc', 'IFSC code', `${ifsc[1]}0${ifsc[2]}`);
      add('bank-name', 'Bank name', bankPrefixes[ifsc[1]]);
    }
    const labelled = upper.match(/(?:A[/JIL1|]?C\.?|ACCOUNT)\s*(?:NO|NUMBER)?\.?\s*[:\-]?\s*(\d[\d ]{7,20}\d)/);
    const account = labelled ? labelled[1].replace(/ /g, '') : (upper.match(/(?<!\d)(\d{11,18})(?!\d)/) || [])[1];
    if (account && account.length >= 9 && account.length <= 18) add('account', 'Account number', account);
  }
  return found;
}
