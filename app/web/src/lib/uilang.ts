// PLT-10 Hindi menus: module, group and screen names in Hindi when the user picks हिन्दी (kept per browser).
// Codes (JV01, SI01...) stay the same, so search and shortcuts do not change. Wording to be checked by a native speaker.
const HI: Record<string, string> = {
  'Home': 'होम', 'Accounting': 'लेखा', 'Vouchers': 'वाउचर', 'Journal Voucher': 'जर्नल वाउचर', 'Payment Voucher': 'भुगतान वाउचर', 'Receipt Voucher': 'प्राप्ति वाउचर',
  'Contra Voucher': 'कॉन्ट्रा वाउचर', 'Debit Note': 'डेबिट नोट', 'Credit Note': 'क्रेडिट नोट', 'Sales Voucher': 'बिक्री वाउचर', 'Purchase Voucher': 'खरीद वाउचर',
  'Reversing Journal': 'उलट जर्नल', 'From Paper': 'कागज़ से', 'Read Paper Books': 'कागज़ी बही पढ़ें', 'Masters': 'मास्टर', 'Ledgers': 'खाते (लेजर)', 'Account Groups': 'खाता समूह',
  'Cost Centres': 'लागत केंद्र', 'Currencies and Rates': 'मुद्राएँ और दरें', 'Planning': 'योजना', 'Budgets': 'बजट', 'Recurring and Deferred Entries': 'आवर्ती और आस्थगित प्रविष्टियाँ',
  'Job Costing': 'जॉब लागत', 'Fixed Assets': 'स्थायी संपत्ति', 'Asset Register': 'संपत्ति रजिस्टर', 'Asset Classes': 'संपत्ति वर्ग', 'Depreciation Run': 'मूल्यह्रास चलाएँ',
  'Fixed Asset Schedule': 'स्थायी संपत्ति अनुसूची', 'Income-tax Depreciation': 'आयकर मूल्यह्रास', 'Period': 'अवधि', 'Year-End Close': 'वर्षांत समापन',
  'Split Company by Year': 'वर्ष अनुसार कंपनी विभाजन', 'Lock Period': 'अवधि लॉक', 'Sales': 'बिक्री', 'Documents': 'दस्तावेज़', 'Quotation': 'कोटेशन', 'Sales Order': 'बिक्री आदेश',
  'Delivery Challan': 'डिलीवरी चालान', 'Sales Invoice': 'बिक्री बिल', 'Invoice by Typing or Voice': 'लिखकर या बोलकर बिल', 'Recurring Invoices': 'आवर्ती बिल', 'Sales Return': 'बिक्री वापसी',
  'Rejection In': 'अस्वीकृत माल प्राप्त', 'Invoice Print': 'बिल प्रिंट', 'Order / Challan View': 'आदेश / चालान देखें', 'Customers': 'ग्राहक', 'Customer Portal': 'ग्राहक पोर्टल',
  'Payments Reported': 'सूचित भुगतान', 'Salesmen and Beats': 'सेल्समैन और बीट', 'Price Lists': 'मूल्य सूची', 'Schemes': 'योजनाएँ (स्कीम)', 'POS': 'काउंटर (POS)',
  'Counter Billing': 'काउंटर बिलिंग', 'Shifts and Day-end': 'शिफ्ट और दिन समाप्ति', 'CRM': 'ग्राहक संबंध (CRM)', 'Leads': 'लीड', 'Sales Pipeline': 'बिक्री पाइपलाइन',
  'Projects': 'परियोजनाएँ', 'Timesheets': 'समय पत्रक', 'Checks': 'जाँच', 'Margin Guard': 'मार्जिन रक्षक', 'Purchase': 'खरीद', 'Purchase Order': 'खरीद आदेश', 'Goods Receipt': 'माल प्राप्ति',
  'Purchase Bill': 'खरीद बिल', 'Purchase Return': 'खरीद वापसी', 'Rejection Out': 'अस्वीकृत माल वापसी', 'Landed Cost': 'पहुँच लागत', 'Bill of Entry': 'बिल ऑफ एंट्री',
  'Scan Purchase Bills': 'खरीद बिल स्कैन करें', 'Vendors': 'विक्रेता', 'Supplier Scores': 'आपूर्तिकर्ता अंक', 'Inventory': 'स्टॉक', 'Stock': 'स्टॉक', 'Items': 'वस्तुएँ', 'Godowns': 'गोदाम',
  'Stock Summary': 'स्टॉक सारांश', 'Kits': 'किट', 'Stock-only Mode': 'केवल स्टॉक मोड', 'Stock Transfer': 'स्टॉक स्थानांतरण', 'Stock Journal': 'स्टॉक जर्नल', 'Physical Stock': 'भौतिक स्टॉक',
  'Reorder': 'पुनः ऑर्डर', 'Festival Reorder': 'त्योहार पुनः ऑर्डर', 'Festival Calendar': 'त्योहार कैलेंडर', 'Expiry': 'समाप्ति तिथि', 'Stock Ageing': 'स्टॉक आयु', 'Stock Movement': 'स्टॉक आवागमन',
  'Serial Numbers': 'सीरियल नंबर', 'Barcode Labels': 'बारकोड लेबल', 'Manufacturing': 'निर्माण', 'Bill of Materials': 'सामग्री सूची (BOM)', 'Production Orders': 'उत्पादन आदेश',
  'Material Planning': 'सामग्री योजना', 'Work in Progress': 'चालू कार्य', 'Job Work Out': 'जॉब वर्क बाहर', 'Job Work In': 'जॉब वर्क अंदर', 'Product Costing': 'उत्पाद लागत',
  'Scrap and By-products': 'स्क्रैप और उप-उत्पाद', 'Gate': 'गेट', 'Visitor Register': 'आगंतुक रजिस्टर', 'Gate Kiosk': 'गेट कियोस्क', 'Quality': 'गुणवत्ता', 'Inspections': 'निरीक्षण',
  'Inspection Plans': 'निरीक्षण योजनाएँ', 'Rejection Analysis': 'अस्वीकृति विश्लेषण', 'Banking': 'बैंकिंग', 'Bank': 'बैंक', 'Bank Reconciliation': 'बैंक मिलान', 'Import Statement': 'स्टेटमेंट आयात',
  'Cheque Register': 'चेक रजिस्टर', 'Post-dated Cheques': 'आगे की तारीख के चेक', 'Cheque Printing': 'चेक प्रिंटिंग', 'e-Payments': 'ई-भुगतान', 'Payment Batches': 'भुगतान बैच',
  'GST': 'जीएसटी', 'Returns': 'रिटर्न', 'GSTR-2B Match': 'GSTR-2B मिलान', 'IMS Actions': 'IMS कार्रवाई', 'ITC Register': 'ITC रजिस्टर', 'GSTR-9 Annual': 'GSTR-9 वार्षिक',
  'ITC-04 Job Work': 'ITC-04 जॉब वर्क', 'QRMP (Quarterly)': 'QRMP (तिमाही)', 'CMP-08 (Composition)': 'CMP-08 (कंपोजिशन)', 'GST Checks': 'जीएसटी जाँच', 'Pre-filing Audit': 'फाइलिंग पूर्व ऑडिट',
  'e-Invoice': 'ई-इनवॉइस', 'e-Way Bill': 'ई-वे बिल', 'Compliance': 'अनुपालन', 'Compliance Calendar': 'अनुपालन कैलेंडर', 'Compliance Radar': 'अनुपालन रडार', 'GST Notices': 'जीएसटी नोटिस', 'Notice Assistant': 'नोटिस सहायक', 'Close the Month': 'माह समापन', 'Loan-Ready Pack': 'ऋण आवेदन पैक', 'Peer Benchmarks': 'समान व्यवसायों से तुलना', 'Edit Log': 'बदलाव रजिस्टर', 'HRMS': 'मानव संसाधन', 'Time and Leave': 'हाज़िरी और छुट्टी', 'Claims': 'दावे', 'GST Returns': 'जीएसटी रिटर्न', 'GST Documents': 'जीएसटी दस्तावेज़', 'Tax Compliance': 'कर अनुपालन', 'Change Password': 'पासवर्ड बदलें', 'Full and Final': 'पूर्ण और अंतिम निपटान', 'Hiring': 'भर्ती', 'Job Openings': 'रिक्त पद', 'Candidates': 'उम्मीदवार', 'Onboarding': 'नए कर्मचारी की शुरुआत', 'Device Attendance': 'मशीन से हाज़िरी', 'Shifts': 'शिफ्ट', 'Shift Roster': 'शिफ्ट रोस्टर', 'Performance': 'प्रदर्शन', 'Appraisals': 'मूल्यांकन',
  'Other Tax': 'अन्य कर', 'TDS and TCS': 'TDS और TCS', 'Payroll': 'वेतन', 'Statutory': 'वैधानिक', 'People': 'कर्मचारी', 'Employees': 'कर्मचारी सूची', 'Attendance': 'उपस्थिति', 'Leave': 'छुट्टी',
  'Expense Claims': 'खर्च दावे', 'Salary': 'वेतन', 'Run Payroll': 'वेतन चलाएँ', 'Salary Structures': 'वेतन संरचना', 'Pay Heads': 'वेतन मद', 'Payslips': 'वेतन पर्ची',
  'Loans and Advances': 'ऋण और अग्रिम', 'Gratuity': 'ग्रेच्युटी', 'PF, ESI and PT': 'PF, ESI और PT', 'Income Tax on Salary': 'वेतन पर आयकर',
  'Form 130 (TDS Certificate)': 'फॉर्म 130 (TDS प्रमाणपत्र)', 'Form 138 (Quarterly TDS)': 'फॉर्म 138 (तिमाही TDS)', 'Reports': 'रिपोर्ट', 'Ask': 'पूछें', 'Ask Your Books': 'अपनी बही से पूछें',
  'Books': 'बहियाँ', 'Day Book': 'रोजनामचा', 'Ledger': 'खाता बही', 'Exceptions': 'अपवाद', 'Unusual Entries': 'असामान्य प्रविष्टियाँ', 'Fraud and Mistake Guard': 'धोखा और गलती रक्षक',
  'Financial': 'वित्तीय', 'Trial Balance': 'तलपट', 'Profit and Loss': 'लाभ और हानि', 'Balance Sheet': 'तुलन पत्र', 'Cash Flow': 'नकद प्रवाह', 'Cash Forecast': 'नकद पूर्वानुमान',
  'Funds Flow': 'निधि प्रवाह', 'Ratio Analysis': 'अनुपात विश्लेषण', 'Cost Centre Report': 'लागत केंद्र रिपोर्ट', 'Custom': 'अपनी रिपोर्ट', 'Report Builder': 'रिपोर्ट बनाएँ',
  'Outstanding': 'बकाया', 'Receivables Ageing': 'लेनदारी आयु', 'Payables Ageing': 'देनदारी आयु', 'Payment Reminders': 'भुगतान स्मरण', 'Collections': 'वसूली', 'Interest on Overdue': 'बकाया पर ब्याज',
  'Late-payer Insights': 'देर से भुगतान करने वाले', 'Collection Coach': 'वसूली सहायक', 'Settings': 'सेटिंग्स', 'Setup': 'सेटअप', 'Company Profile': 'कंपनी प्रोफ़ाइल', 'New Company': 'नई कंपनी', 'Digital Signature': 'डिजिटल हस्ताक्षर',
  'AI Helpers': 'AI सहायक', 'This Computer': 'यह कंप्यूटर', 'Desktop Sync Keys': 'डेस्कटॉप सिंक कुंजियाँ', 'Company Settings': 'कंपनी सेटिंग्स', 'API and Webhooks': 'API और वेबहुक',
  'GST States, Units, Rates': 'जीएसटी राज्य, इकाइयाँ, दरें', 'Users and Roles': 'उपयोगकर्ता और भूमिकाएँ', 'Approvals': 'स्वीकृतियाँ', 'Approval Rules': 'स्वीकृति नियम', 'Custom Fields': 'अतिरिक्त फ़ील्ड',
  'Find by Field': 'फ़ील्ड से खोजें', 'Number Series': 'नंबर श्रृंखला', 'GSTINs and Branches': 'GSTIN और शाखाएँ', 'Import Data': 'डेटा आयात', 'Export Data': 'डेटा निर्यात',
  'Backup and Restore': 'बैकअप और पुनर्स्थापना', 'Build': 'निर्माण स्थिति', 'Build Progress': 'निर्माण प्रगति', 'Dashboard': 'डैशबोर्ड', 'Group Accounts': 'समूह लेखा (समेकित)', 'Company Users': 'कंपनी उपयोगकर्ता', 'Practice': 'प्रैक्टिस (CA)', 'My Clients': 'मेरे क्लाइंट', 'Add-ons': 'ऐड-ऑन', 'Bills from Vendors': 'विक्रेताओं से आए बिल',
  'Email Settings': 'ईमेल सेटिंग्स', 'Sent Mail': 'भेजे गए ईमेल', 'Invoice Templates': 'बिल के नमूने',
};
const KEY = 'nm_ui_lang';
let cur = (typeof localStorage !== 'undefined' && localStorage.getItem(KEY)) || 'en';
export const uiLang = () => cur;
export const setUiLang = (l: string) => { cur = l === 'hi' ? 'hi' : 'en'; try { localStorage.setItem(KEY, cur); } catch { /* private mode */ } };
/** Menu text in the chosen language (English when there is no Hindi for it). */
export const tr = (s: string) => cur === 'hi' ? HI[s] || s : s;
/** For search: both the English and the Hindi name. */
export const both = (s: string) => HI[s] ? s + ' ' + HI[s] : s;
export const MENU_HI = HI;
