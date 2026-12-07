// ============================================================
//  SETTINGS: the only file you need to edit
// ============================================================
window.APP_CONFIG = {
  // Paste the Technician Database "Web app" URL between the quotes (README step 3).
  // While this is empty the app runs in DEMO MODE with made-up technicians:
  // log in with username demo and password demo.
  API_URL: 'https://script.google.com/macros/s/AKfycbwTj2u0RaC0c_7c2NemvzmShg3fH-l53OssjLM6FSwHfMUJb1obJYl5GYF344xokWFFxg/exec',

  APP_NAME: 'Technician Database',

  // Piano Service Reports app link, used in the login message you send to technicians
  REPAIR_APP_URL: 'https://anindubandara.github.io/Piano-Serivce-Reports/',

  // Printed on the simple certificate (the official one comes from your PDF template)
  CERT_ORG: 'Yamaha Music Gulf FZE',
  CERT_SIGNER_NAME: 'Anindu Bandara',
  CERT_SIGNER_TITLE: 'Head of Piano After-Sales Service',

  // Fonts used in the training report PowerPoint. They must be installed on the computer that opens it.
  // If the titles come out in a different font, change this to the name PowerPoint shows for GT America Compressed.
  REPORT_TITLE_FONT: 'GT America Y Compressed',
  REPORT_BODY_FONT: 'Calibri',
};
