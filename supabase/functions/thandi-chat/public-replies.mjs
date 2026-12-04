import { NIGHT_POOL_NOTICE, POOL_FEES, outdoorPoolTotal } from "./pool-policy.mjs";

const replies = Object.freeze({
  welcome: "Welcome to Cosy Corner Guest House. I can help with rooms, the pool, breakfast or preparing a booking request.",
  rooms: "We have five double rooms for up to two guests each. Rooms 1, 2 and 4 are en-suite. Rooms 3 and 5 share a toilet. All rooms have free WiFi, a Smart TV, a bar fridge and air conditioning.",
  rates: "Listed room rates are R350 for Day, R450 for Night, R200 for a three-hour Short Stay and R625 for Full Day & Night. The owner confirms availability, room arrangements and the final price.",
  pool: `Day and Full Day & Night bookings include swimming during permitted daytime hours. Night and Short Stay bookings exclude pool access. Daytime pool access for outdoor visitors is R${POOL_FEES.adult} per adult, R${POOL_FEES.child} per child and R${POOL_FEES.coolerBox} per cooler box. One adult, one child and one cooler box total R${outdoorPoolTotal({ adults: 1, children: 1, coolerBoxes: 1 })}. Please ask the owner for exact pool hours.`,
  night_pool: NIGHT_POOL_NOTICE,
  breakfast: "Healthy Breakfast is R70 per person and Classic Breakfast is R90. Each includes a choice of juice, tea, coffee or cappuccino. Hot chocolate is R11 extra per serving. Please order in advance.",
  parking: "Secure parking is available at Cosy Corner Guest House.",
  wifi: "Free WiFi is available in all rooms.",
  location: "Find Cosy Corner Guest House at 4763 Phase 4, Hlalanikahle, eMalahleni, 1045, Mpumalanga.",
  hours: "Standard check-in is 10:00 AM and check-out is 9:00 AM. Day bookings run 10:00 AM to 4:00 PM and Night bookings run 5:00 PM to 9:00 AM. Full Day & Night runs for 24 hours. Ask the owner about early check-in or late check-out.",
  rules: "Please keep noise down after 10:00 PM, smoke only in designated areas and arrange visitors with the owner. Cancelled bookings have a 14% cancellation fee. Please ask the owner about refunds and changes.",
  grounds: "There are two traditional thatched rondavels on the grounds. Ask the team about using this outdoor space.",
  booking: "What name, booking type, arrival date and number of guests should I put on your request? For an overnight stay, please include a departure date. You can also give me a preferred room and WhatsApp number.",
  dates: "What dates would you like, and would you like breakfast?",
  drinks: "Which drink would you like with each breakfast? You can choose juice, tea, coffee or cappuccino, or hot chocolate for R11 extra per serving.",
  review: "You can add or correct any booking details here, then choose Prepare Booking Summary to review your request before sending it on WhatsApp.",
  owner: "The owner confirms availability, final prices, payment details and bookings on the official WhatsApp number shown on this site.",
});

export const PUBLIC_REPLY_TOPICS = [...Object.keys(replies), "availability"].join(", ");

export function publicReply(topic) {
  return typeof topic === "string" && Object.hasOwn(replies, topic) ? replies[topic] : replies.owner;
}
