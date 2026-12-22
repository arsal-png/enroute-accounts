// One list drives the student form, the student page and the printed profile.
export const STAGES = [['inquiry', 'Inquiry'], ['documents', 'Collecting documents'], ['applied', 'Applied'], ['offer', 'Offer received'], ['visa_applied', 'Visa applied'], ['approved', 'Visa approved'], ['rejected', 'Visa refused'], ['closed', 'Closed']]
export const stageLabel = (s) => STAGES.find((x) => x[0] === s)?.[1] || 'Stage not set'
export const statusFor = (stage) => (stage === 'approved' ? 'completed' : ['rejected', 'closed'].includes(stage) ? 'closed' : 'active')
export const GROUPS = [
  ['Personal', [['father_name', 'Father’s name'], ['dob', 'Date of birth', 'date'], ['cnic', 'CNIC'], ['passport_no', 'Passport no.'], ['passport_expiry', 'Passport expiry', 'date'], ['phone', 'Phone', 'tel'], ['email', 'Email', 'email'], ['address', 'Address']]],
  ['Education', [['qualification', 'Last qualification'], ['grades', 'Marks / CGPA'], ['english_test', 'English test and score']]],
  ['Application', [['country', 'Country'], ['university', 'University'], ['program', 'Program'], ['intake', 'Intake'], ['counsellor', 'Counsellor'], ['source', 'How they found us'], ['follow_up', 'Next follow-up', 'date']]],
]
export const FIELDS = GROUPS.flatMap((g) => g[1])
export const DOCS = ['Passport', 'CNIC', 'Photographs', 'Degrees and transcripts', 'English test result', 'Bank statement', 'Offer letter', 'Statement of purpose', 'Reference letters', 'Experience letter', 'Police certificate', 'Medical']
