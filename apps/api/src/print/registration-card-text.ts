/**
 * Fixed texts of EMMA's registration card, word for word (template of 2026-12-19).
 * Legal wording: change it only when the hotel's own card changes.
 */

export const HOTEL_HEADER = {
  name: 'prize Schweiz GmbH',
  lines: ['Viktoriastrasse   21', '3013   Bern   Switzerland'],
  vatNumber: 'CHE-212.248.660',
};

/** The IBAN comes from HOTEL_IBAN on the server: the repository is public. Without it the card has no IBAN. */
export function hotelHeaderLines(iban = process.env.HOTEL_IBAN): string[] {
  return [...HOTEL_HEADER.lines, [HOTEL_HEADER.vatNumber, iban?.trim()].filter(Boolean).join('   ')];
}

export type CardClause = { title: string; text: string; checkbox: boolean };

export const CARD_CLAUSES: readonly CardClause[] = [
  {
    title: 'Radisson Rewards Program',
    checkbox: true,
    text: 'Yes, I agree to become a Radisson Rewards member and start enjoying instant benefits and recognition right away for my stay. I understand and agree that my participation in Radisson Rewards is subject to the terms and conditions available at https://www.radissonhotels.com/en-us/terms-and-conditions and I acknowledge that my personal data will be processed in accordance to the Radisson Privacy Notice available at https://www.radissonhotels.com/en-us/privacy and at the front desk.',
  },
  {
    title: 'Commercial Communications',
    checkbox: true,
    text: 'Yes, I agree to receive commercial communications relating to hotel products and services of the Radisson Hotel Group, including special offers and promotions and I consent to the processing of my personal data for that purpose as described in the Radisson Privacy Notice available at https://www.radissonhotels.com/en-us/privacy and at the front desk.',
  },
  {
    title: 'Express Check-Out',
    checkbox: true,
    text: 'I hereby authorize prizeotel Bern-City to charge my credit card, provided at check-in, for services used, but not paid upon my departure. I understand and agree that my invoice may be sent by email.',
  },
  {
    title: 'Hotel Regulations & Information',
    checkbox: true,
    text: 'I accept and agree to obey the Hotel Regulations. In the event of culpable damage, contamination or misuse of the furnishings in the design bedroom and hotel complex by the guest, the hotel is entitled to take action against the guest for compensation for the losses thus incurred. There is a strict ban on smoking throughout the hotel site. Smoking is only permitted in designated smoking areas outside the hotel. If the guest breaches the smoking ban in the hotel bedrooms and/or public areas of the hotel, the hotel reserves the right to charge the guest the costs incurred for cleaning and restoration. This may also include loss of earnings on the part of the hotel if the room cannot be let while it is being repaired. If the guest dismantles, damages or intentionally disables the smoke detectors fitted for the purposes of fire prevention, the hotel reserves the right the right to charge the guest any cost incurred for repair or replacement. The customer is at liberty to demonstrate that no losses were incurred or that the losses incurred were not in the amount claimed.',
  },
  {
    title: 'Privacy Notice',
    checkbox: false,
    text: 'I understand that by registering to stay in this hotel, my personal data will be processed for the purposes described in, and in accordance with the Radisson Privacy Notice available at https://www.radissonhotels.com/en-us/privacy and at the front desk.',
  },
  {
    title: 'Liability',
    checkbox: false,
    text: 'Other than for death or personal injury caused by the fault of the Hotel the Hotel’s liability to the guests is limited to the price of the booking. In all other cases the guests indemnify the Hotel from and against any and all liability, claims or damages resulting or arising from the booking. The Hotel will not be liable for failure to perform to the extent that the failure is caused by any factor beyond its control. The guest is responsible for any damage caused to the allocated rooms and shall pay to the Hotel the amount required to repair any such damage. Guests should ensure that valuables are covered by the guests own insurance policy and the Hotel is not liable for any theft , loss or damage of the guests personal property or valuables whether stored in the room, the room safe or given to the hotel to hold in custody except to the extent that it is evidenced that the loss or damage is caused by Hotel staff and in such case the Hotel’s liability will be limited to the lower of the price of the booking or the local currency equivalent of 200 CHF. Valuables should under no circumstances be stored in luggage given to be held in custody by the Hotel. In the exceptional case that a guest needs to store valuables, such valuables should be handed over to the Hotel’s general manager or financial controller against a signed statement of receipt. Guests must report any loss of or damage to their property or any claims they may have immediately on discovery to the Hotel’s Management, and shall make themselves available to assist with any reports made by the Hotel to the police. No claim will be accepted if it is not reported within 7 days after the guest’s departure.',
  },
];
