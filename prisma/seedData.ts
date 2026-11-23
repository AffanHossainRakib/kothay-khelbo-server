// Seed data for areas, sports and venues. Photos are Unsplash images (free
// licence, credited in the README), linked by URL, so they have no Cloudinary
// publicId and are never deleted by the API.

const unsplash = (id: string) => ({
  url: `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1600&q=80`,
  publicId: null,
});

export const AREAS = [
  "Aftabnagar",
  "Badda",
  "Banasree",
  "Dhanmondi",
  "Khilgaon",
  "Motijheel",
  "Rampura",
  "Wari",
];

export const SPORTS = ["Football", "Futsal", "Cricket", "Badminton"];

// Extra owners so search shows more than one owner's venues. Their passwords
// are random: nobody logs in as them.
export const EXTRA_OWNERS = [
  {
    email: "sabbir.ahmed@kothaykhelbo.demo",
    name: "Sabbir Ahmed",
    phone: "01819456721",
  },
  {
    email: "nusrat.jahan@kothaykhelbo.demo",
    name: "Nusrat Jahan",
    phone: "01675239804",
  },
];

type TSeedField = {
  name: string;
  sport: string;
  basePrice: number;
  peakPrice: number;
};

export type TSeedVenue = {
  // Fixed ids, so running the seed again updates instead of duplicating.
  id: string;
  ownerEmail: string;
  name: string;
  area: string;
  address: string;
  mapUrl: string;
  description: string;
  rules: string;
  facilities: string[];
  openHour: number;
  closeHour: number;
  status: "APPROVED" | "PENDING" | "REJECTED";
  rejectionReason?: string;
  photos: { url: string; publicId: null }[];
  fields: TSeedField[];
};

const venueId = (n: number) =>
  `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const fieldId = (venue: number, field: number) =>
  `f0000000-0000-4000-8000-${String(venue * 100 + field).padStart(12, "0")}`;

const maps = (q: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

const DEMO_OWNER = "owner@kothaykhelbo.demo";
const SABBIR = "sabbir.ahmed@kothaykhelbo.demo";
const NUSRAT = "nusrat.jahan@kothaykhelbo.demo";

export const VENUES: TSeedVenue[] = [
  {
    id: venueId(1),
    ownerEmail: DEMO_OWNER,
    name: "Aftabnagar Arena",
    area: "Aftabnagar",
    address: "Block C, Road 4, Aftabnagar, Dhaka 1212",
    mapUrl: maps("Block C Road 4 Aftabnagar Dhaka"),
    description:
      "Rooftop 5-a-side artificial turf with LED floodlights, 10 minutes from Aftabnagar main road. Spare bibs and a match ball are free to use.",
    rules:
      "Turf shoes only, no metal studs. Arrive 10 minutes early. No smoking on the roof.",
    facilities: [
      "Floodlights",
      "Parking",
      "Washroom",
      "Changing room",
      "Drinking water",
    ],
    openHour: 6,
    closeHour: 26,
    status: "APPROVED",
    photos: [
      unsplash("1431324155629-1a6deb1dec8d"),
      unsplash("1529900748604-07564a03e7a6"),
      unsplash("1531415074968-036ba1b575da"),
    ],
    fields: [
      { name: "Field A", sport: "Football", basePrice: 1800, peakPrice: 2400 },
      { name: "Field B", sport: "Cricket", basePrice: 1500, peakPrice: 2000 },
    ],
  },
  {
    id: venueId(2),
    ownerEmail: DEMO_OWNER,
    name: "Rampura Kickoff Turf",
    area: "Rampura",
    address: "House 41, DIT Road, West Rampura, Dhaka 1219",
    mapUrl: maps("DIT Road West Rampura Dhaka"),
    description:
      "Two ground-level pitches behind the Rampura TV centre lane: a 7-a-side football turf and a smaller futsal court with rebound boards.",
    rules:
      "Bookings start on the hour. Clear the pitch 5 minutes before your slot ends.",
    facilities: ["Floodlights", "Washroom", "Drinking water", "Seating"],
    openHour: 7,
    closeHour: 24,
    status: "APPROVED",
    photos: [
      unsplash("1556056504-5c7696c4c28d"),
      unsplash("1551958219-acbc608c6377"),
      unsplash("1526232761682-d26e03ac148e"),
    ],
    fields: [
      {
        name: "Main pitch",
        sport: "Football",
        basePrice: 1500,
        peakPrice: 2000,
      },
      {
        name: "Futsal court",
        sport: "Futsal",
        basePrice: 1200,
        peakPrice: 1600,
      },
    ],
  },
  {
    id: venueId(3),
    ownerEmail: DEMO_OWNER,
    name: "Banasree Shuttle Court",
    area: "Banasree",
    address: "Block D, Road 6, Banasree, Dhaka 1219",
    mapUrl: maps("Block D Road 6 Banasree Dhaka"),
    description:
      "Indoor badminton hall with two wooden-floor courts, proper lighting and no wind. Shuttles are sold at the desk.",
    rules:
      "Non-marking shoes only. Bring your own racket; loaners are limited.",
    facilities: ["Washroom", "Changing room", "Drinking water", "Seating"],
    openHour: 6,
    closeHour: 23,
    status: "APPROVED",
    photos: [
      unsplash("1626224583764-f87db24ac4ea"),
      unsplash("1617696618050-b0fef0c666af"),
      unsplash("1521537634581-0dced2fee2ef"),
    ],
    fields: [
      { name: "Court 1", sport: "Badminton", basePrice: 600, peakPrice: 800 },
      { name: "Court 2", sport: "Badminton", basePrice: 600, peakPrice: 800 },
    ],
  },
  {
    id: venueId(4),
    ownerEmail: DEMO_OWNER,
    name: "Wari Rooftop Turf",
    area: "Wari",
    address: "12 Rankin Street, Wari, Dhaka 1203",
    mapUrl: maps("Rankin Street Wari Dhaka"),
    description:
      "New 5-a-side rooftop turf above a family-run garment shop, opening this winter.",
    rules: "Turf shoes only. No food on the pitch.",
    facilities: ["Floodlights", "Washroom", "Drinking water"],
    openHour: 7,
    closeHour: 24,
    status: "PENDING",
    photos: [
      unsplash("1589487391730-58f20eb2c308"),
      unsplash("1459865264687-595d652de67e"),
    ],
    fields: [
      { name: "Field A", sport: "Football", basePrice: 1400, peakPrice: 1800 },
    ],
  },
  {
    id: venueId(5),
    ownerEmail: DEMO_OWNER,
    name: "Khilgaon Box Cricket",
    area: "Khilgaon",
    address: "Road 3, Khilgaon Taltola, Dhaka 1219",
    mapUrl: maps("Khilgaon Taltola Dhaka"),
    description: "Netted box cricket lane with a bowling machine on request.",
    rules: "Tennis-ball cricket only. Helmets recommended.",
    facilities: ["Floodlights", "Drinking water"],
    openHour: 8,
    closeHour: 23,
    status: "REJECTED",
    rejectionReason:
      "The photos don't show the playing area. Add a photo of the net and pitch.",
    photos: [unsplash("1540747913346-19e32dc3e97e")],
    fields: [
      { name: "Lane 1", sport: "Cricket", basePrice: 1200, peakPrice: 1500 },
    ],
  },
  {
    id: venueId(6),
    ownerEmail: SABBIR,
    name: "Motijheel Sports Hub",
    area: "Motijheel",
    address: "45 Dilkusha C/A, Motijheel, Dhaka 1000",
    mapUrl: maps("Dilkusha Commercial Area Motijheel Dhaka"),
    description:
      "Office-district turf a short walk from Shapla Chattar. Popular for after-work games, so evenings fill up early on weekdays.",
    rules: "Teams of up to 14 players. Lockers are first come, first served.",
    facilities: [
      "Floodlights",
      "Washroom",
      "Changing room",
      "Drinking water",
      "Cafeteria",
    ],
    openHour: 6,
    closeHour: 24,
    status: "APPROVED",
    photos: [
      unsplash("1553778263-73a83bab9b0c"),
      unsplash("1600679472829-3044539ce8ed"),
      unsplash("1486286701208-1d58e9338013"),
    ],
    fields: [
      { name: "Turf 1", sport: "Football", basePrice: 2000, peakPrice: 2600 },
      { name: "Turf 2", sport: "Futsal", basePrice: 1600, peakPrice: 2000 },
    ],
  },
  {
    id: venueId(7),
    ownerEmail: SABBIR,
    name: "Badda Night Turf",
    area: "Badda",
    address: "Pragati Sarani, Middle Badda, Dhaka 1212",
    mapUrl: maps("Pragati Sarani Middle Badda Dhaka"),
    description:
      "Late-night turf next to Pragati Sarani that stays open until 4 AM. Floodlit, with a small seating stand for friends waiting their turn.",
    rules: "Keep the noise down after midnight. Last booking starts at 3 AM.",
    facilities: [
      "Floodlights",
      "Parking",
      "Washroom",
      "Seating",
      "Drinking water",
    ],
    openHour: 16,
    closeHour: 28,
    status: "APPROVED",
    photos: [
      unsplash("1517466787929-bc90951d0974"),
      unsplash("1560272564-c83b66b1ad12"),
      unsplash("1510051640316-cee39563ddab"),
    ],
    fields: [
      {
        name: "Main turf",
        sport: "Football",
        basePrice: 1700,
        peakPrice: 2200,
      },
    ],
  },
  {
    id: venueId(8),
    ownerEmail: SABBIR,
    name: "Dhanmondi Box Cricket",
    area: "Dhanmondi",
    address: "House 18, Road 27 (old), Dhanmondi, Dhaka 1209",
    mapUrl: maps("Road 27 Dhanmondi Dhaka"),
    description:
      "Fully netted box cricket arena with a turf pitch and stumps provided. Good for 6-a-side tape-ball matches.",
    rules: "Tape or tennis ball only. No hard balls.",
    facilities: ["Floodlights", "Washroom", "Drinking water", "First aid"],
    openHour: 8,
    closeHour: 24,
    status: "APPROVED",
    photos: [
      unsplash("1624526267942-ab0ff8a3e972"),
      unsplash("1531415074968-036ba1b575da"),
      unsplash("1540747913346-19e32dc3e97e"),
    ],
    fields: [
      { name: "Box 1", sport: "Cricket", basePrice: 1400, peakPrice: 1900 },
    ],
  },
  {
    id: venueId(9),
    ownerEmail: NUSRAT,
    name: "Wari Shuttle Court",
    area: "Wari",
    address: "7 Larmini Street, Wari, Dhaka 1203",
    mapUrl: maps("Larmini Street Wari Dhaka"),
    description:
      "Two indoor badminton courts with synthetic mats, run by a local club. Morning slots are quiet and cheap.",
    rules: "Non-marking shoes only. Children under 12 must come with an adult.",
    facilities: ["Washroom", "Drinking water", "Seating", "First aid"],
    openHour: 6,
    closeHour: 22,
    status: "APPROVED",
    photos: [
      unsplash("1617696618050-b0fef0c666af"),
      unsplash("1626224583764-f87db24ac4ea"),
      unsplash("1521537634581-0dced2fee2ef"),
    ],
    fields: [
      { name: "Court A", sport: "Badminton", basePrice: 500, peakPrice: 700 },
      { name: "Court B", sport: "Badminton", basePrice: 500, peakPrice: 700 },
    ],
  },
  {
    id: venueId(10),
    ownerEmail: NUSRAT,
    name: "Khilgaon Futsal Ground",
    area: "Khilgaon",
    address: "Shahid Baki Road, Khilgaon, Dhaka 1219",
    mapUrl: maps("Shahid Baki Road Khilgaon Dhaka"),
    description:
      "A futsal court and a full-size 7-a-side pitch side by side, five minutes from Khilgaon flyover.",
    rules:
      "Boots with rubber studs only. Booking holder must carry a phone on the day.",
    facilities: [
      "Floodlights",
      "Parking",
      "Washroom",
      "Changing room",
      "Drinking water",
      "Cafeteria",
    ],
    openHour: 7,
    closeHour: 25,
    status: "APPROVED",
    photos: [
      unsplash("1624880357913-a8539238245b"),
      unsplash("1626248801379-51a0748a5f96"),
      unsplash("1575361204480-aadea25e6e68"),
    ],
    fields: [
      {
        name: "Futsal court",
        sport: "Futsal",
        basePrice: 1300,
        peakPrice: 1700,
      },
      {
        name: "7-a-side pitch",
        sport: "Football",
        basePrice: 1600,
        peakPrice: 2100,
      },
    ],
  },
  {
    id: venueId(11),
    ownerEmail: NUSRAT,
    name: "Banasree Green Field",
    area: "Banasree",
    address: "Main Road, Block F, Banasree, Dhaka 1219",
    mapUrl: maps("Block F Main Road Banasree Dhaka"),
    description:
      "Open-air football turf with a cricket practice net on the side. Shaded seating along one touchline.",
    rules: "No glass bottles. Parking is limited to 6 cars.",
    facilities: ["Floodlights", "Parking", "Washroom", "Seating"],
    openHour: 6,
    closeHour: 24,
    status: "APPROVED",
    photos: [
      unsplash("1543351611-58f69d7c1781"),
      unsplash("1574629810360-7efbbe195018"),
      unsplash("1579952363873-27f3bade9f55"),
    ],
    fields: [
      {
        name: "Football turf",
        sport: "Football",
        basePrice: 1600,
        peakPrice: 2100,
      },
      {
        name: "Practice net",
        sport: "Cricket",
        basePrice: 900,
        peakPrice: 1200,
      },
    ],
  },
];
