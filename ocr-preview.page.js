const scanTypes = {
  aadhaar: {
    heading: 'Scan Aadhaar',
    description: 'Explore how Aadhaar details might be reviewed for your personal profile.',
    upload: 'Choose an Aadhaar document'
  },
  bank: {
    heading: 'Scan a cheque or bank statement',
    description: 'Explore how bank account details might be reviewed from a cheque or statement.',
    upload: 'Choose a cheque or bank statement'
  },
  card: {
    heading: 'Scan a payment card',
    description: 'Explore card details for review. Avoid capturing CVV or full card numbers.',
    upload: 'Choose a payment card image'
  }
};
const selected = scanTypes[new URLSearchParams(location.search).get('type')];
if (selected) {
  document.getElementById('scan-heading').textContent = selected.heading;
  document.getElementById('scan-description').textContent = selected.description;
  document.getElementById('upload-heading').textContent = selected.upload;
}

