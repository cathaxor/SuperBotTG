const { escapeHtml, getFooter } = require('../core/cmdHelper');

// ==========================================
// 🕵️ 100% OFFLINE REALISTIC MULTI-COUNTRY FAKE IDENTITY GENERATOR
// Zero dead external APIs — instant 0ms response!
// ==========================================
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randDigits = (n) => Array.from({ length: n }, () => randInt(0, 9)).join('');

const COUNTRIES = {
    US: {
        name: 'United States', flag: '🇺🇸', currency: 'USD ($)', tz: 'UTC-5 (EST)',
        firstM: ['Liam', 'Noah', 'Oliver', 'Elijah', 'James', 'Lucas', 'Mason', 'Ethan', 'Logan', 'Daniel'],
        firstF: ['Olivia', 'Emma', 'Ava', 'Sophia', 'Isabella', 'Mia', 'Harper', 'Evelyn', 'Amelia', 'Chloe'],
        last: ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Miller', 'Davis', 'Wilson', 'Taylor', 'Clark'],
        streets: ['Maple Ave', 'Oak St', 'Cedar Ln', 'Pine Blvd', 'Washington Ave', 'Lakeview Dr', 'Parkway Rd'],
        places: [
            { city: 'Austin', state: 'Texas', zip: () => `787${randDigits(2)}` },
            { city: 'Seattle', state: 'Washington', zip: () => `981${randDigits(2)}` },
            { city: 'Brooklyn', state: 'New York', zip: () => `112${randDigits(2)}` },
            { city: 'Chicago', state: 'Illinois', zip: () => `606${randDigits(2)}` },
            { city: 'Miami', state: 'Florida', zip: () => `331${randDigits(2)}` }
        ],
        phone: () => `+1 (${randInt(201, 989)}) ${randInt(200, 999)}-${randDigits(4)}`
    },
    UK: {
        name: 'United Kingdom', flag: '🇬🇧', currency: 'GBP (£)', tz: 'UTC+0 (GMT)',
        firstM: ['Oliver', 'George', 'Arthur', 'Noah', 'Harry', 'Leo', 'Oscar', 'Jack', 'Charlie', 'Henry'],
        firstF: ['Amelia', 'Isla', 'Ava', 'Mia', 'Ivy', 'Lily', 'Grace', 'Freya', 'Florence', 'Willow'],
        last: ['Smith', 'Jones', 'Taylor', 'Brown', 'Davies', 'Evans', 'Wilson', 'Thomas', 'Roberts', 'Walker'],
        streets: ['High Street', 'Station Road', 'Victoria Road', 'Church Lane', 'King Street', 'London Road'],
        places: [
            { city: 'London', state: 'Greater London', zip: () => `SW${randInt(1, 19)} ${randInt(1, 9)}AA` },
            { city: 'Manchester', state: 'Greater Manchester', zip: () => `M${randInt(1, 20)} ${randInt(1, 9)}BG` },
            { city: 'Birmingham', state: 'West Midlands', zip: () => `B${randInt(1, 18)} ${randInt(1, 9)}TH` },
            { city: 'Edinburgh', state: 'Scotland', zip: () => `EH${randInt(1, 12)} ${randInt(1, 9)}LP` }
        ],
        phone: () => `+44 7${randInt(400, 999)} ${randDigits(6)}`
    },
    BD: {
        name: 'Bangladesh', flag: '🇧🇩', currency: 'BDT (৳)', tz: 'UTC+6 (BST)',
        firstM: ['Arif', 'Tanvir', 'Sakib', 'Mehedi', 'Nafis', 'Rakib', 'Farhan', 'Mahmud', 'Imran', 'Sajid'],
        firstF: ['Nusrat', 'Farzana', 'Tasnim', 'Sadia', 'Mim', 'Jannat', 'Maliha', 'Lamia', 'Tanjina', 'Raisa'],
        last: ['Rahman', 'Hasan', 'Islam', 'Ahmed', 'Hossain', 'Chowdhury', 'Karim', 'Siddique', 'Khan', 'Uddin'],
        streets: ['Mirpur Road', 'Dhanmondi Rd', 'Gulshan Ave', 'Uttara Sector 7', 'Banani Rd 11', 'Agrabad C/A'],
        places: [
            { city: 'Dhaka', state: 'Dhaka Division', zip: () => `12${randInt(0, 3)}${randInt(0, 9)}` },
            { city: 'Chattogram', state: 'Chattogram Division', zip: () => `400${randInt(0, 9)}` },
            { city: 'Sylhet', state: 'Sylhet Division', zip: () => `310${randInt(0, 9)}` },
            { city: 'Rajshahi', state: 'Rajshahi Division', zip: () => `600${randInt(0, 9)}` }
        ],
        phone: () => `+880 1${pick(['3', '4', '5', '6', '7', '8', '9'])}${randDigits(2)}-${randDigits(6)}`
    },
    CA: {
        name: 'Canada', flag: '🇨🇦', currency: 'CAD ($)', tz: 'UTC-5 (EST)',
        firstM: ['Liam', 'Noah', 'William', 'Benjamin', 'Lucas', 'Nathan', 'Ethan', 'Owen', 'Jacob', 'Samuel'],
        firstF: ['Olivia', 'Emma', 'Charlotte', 'Amelia', 'Sophia', 'Chloe', 'Maya', 'Hannah', 'Zoe', 'Aria'],
        last: ['Tremblay', 'Gagnon', 'Roy', 'Smith', 'Brown', 'Wilson', 'Martin', 'Campbell', 'Anderson', 'Scott'],
        streets: ['Yonge St', 'Queen St W', 'Bloor St', 'Robson St', 'Rue Sainte-Catherine', 'Jasper Ave'],
        places: [
            { city: 'Toronto', state: 'Ontario', zip: () => `M${randInt(1, 9)}${pick(['A', 'B', 'C', 'E'])} ${randInt(1, 9)}K${randInt(1, 9)}` },
            { city: 'Vancouver', state: 'British Columbia', zip: () => `V${randInt(5, 6)}${pick(['A', 'B', 'C', 'K'])} ${randInt(1, 9)}T${randInt(1, 9)}` },
            { city: 'Montreal', state: 'Quebec', zip: () => `H${randInt(1, 4)}${pick(['A', 'B', 'C', 'X'])} ${randInt(1, 9)}Y${randInt(1, 9)}` }
        ],
        phone: () => `+1 (${pick(['416', '647', '604', '514', '403'])}) ${randInt(200, 999)}-${randDigits(4)}`
    },
    AU: {
        name: 'Australia', flag: '🇦🇺', currency: 'AUD ($)', tz: 'UTC+10 (AEST)',
        firstM: ['Oliver', 'Noah', 'Jack', 'William', 'Leo', 'Lucas', 'Thomas', 'Henry', 'Charlie', 'Ethan'],
        firstF: ['Charlotte', 'Olivia', 'Amelia', 'Isla', 'Mia', 'Ava', 'Grace', 'Willow', 'Harper', 'Chloe'],
        last: ['Smith', 'Jones', 'Williams', 'Brown', 'Wilson', 'Taylor', 'Anderson', 'White', 'Martin', 'Kelly'],
        streets: ['George Street', 'Collins Street', 'Queen Street', 'King William St', 'Pitt Street'],
        places: [
            { city: 'Sydney', state: 'New South Wales', zip: () => `20${randInt(0, 6)}${randInt(0, 9)}` },
            { city: 'Melbourne', state: 'Victoria', zip: () => `30${randInt(0, 6)}${randInt(0, 9)}` },
            { city: 'Brisbane', state: 'Queensland', zip: () => `40${randInt(0, 5)}${randInt(0, 9)}` }
        ],
        phone: () => `+61 4${randDigits(2)} ${randDigits(3)} ${randDigits(3)}`
    },
    DE: {
        name: 'Germany', flag: '🇩🇪', currency: 'EUR (€)', tz: 'UTC+1 (CET)',
        firstM: ['Noah', 'Matteo', 'Elias', 'Finn', 'Leon', 'Theo', 'Paul', 'Emil', 'Henry', 'Felix'],
        firstF: ['Emilia', 'Hannah', 'Sophia', 'Emma', 'Mia', 'Mila', 'Lina', 'Ella', 'Klara', 'Lea'],
        last: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann'],
        streets: ['Friedrichstraße', 'Berliner Allee', 'Hauptstraße', 'Goethestraße', 'Schillerstraße'],
        places: [
            { city: 'Berlin', state: 'Berlin', zip: () => `10${randDigits(3)}` },
            { city: 'Munich', state: 'Bavaria', zip: () => `80${randDigits(3)}` },
            { city: 'Hamburg', state: 'Hamburg', zip: () => `20${randDigits(3)}` }
        ],
        phone: () => `+49 15${randInt(1, 9)} ${randDigits(8)}`
    },
    IN: {
        name: 'India', flag: '🇮🇳', currency: 'INR (₹)', tz: 'UTC+5:30 (IST)',
        firstM: ['Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Rohan', 'Kabir', 'Reyansh', 'Aryan', 'Dev'],
        firstF: ['Ananya', 'Diya', 'Aadhya', 'Saanvi', 'Myra', 'Kavya', 'Isha', 'Meera', 'Riya', 'Priya'],
        last: ['Sharma', 'Verma', 'Patel', 'Gupta', 'Singh', 'Kumar', 'Nair', 'Mehta', 'Iyer', 'Desai'],
        streets: ['MG Road', 'Linking Road', 'Park Street', 'Indiranagar 100ft Rd', 'Connaught Place'],
        places: [
            { city: 'Mumbai', state: 'Maharashtra', zip: () => `4000${randInt(10, 99)}` },
            { city: 'Bengaluru', state: 'Karnataka', zip: () => `5600${randInt(10, 99)}` },
            { city: 'New Delhi', state: 'Delhi', zip: () => `1100${randInt(10, 99)}` },
            { city: 'Kolkata', state: 'West Bengal', zip: () => `7000${randInt(10, 99)}` }
        ],
        phone: () => `+91 ${pick(['9', '8', '7'])}${randDigits(9)}`
    }
};

module.exports = (bot) => {
    bot.onText(/^\/fake(?:@[a-zA-Z0-9_]+)?(?:\s+([a-zA-Z]{2}))?$/i, (msg, match) => {
        const chatId = msg.chat.id;
        const code = (match[1] || 'US').toUpperCase();
        const c = COUNTRIES[code];

        if (!c) {
            return bot.sendMessage(
                chatId,
                `⚠️ <b>Unsupported Country Code:</b> <code>${escapeHtml(code)}</code>\n` +
                `<b>Available:</b> <code>US</code>, <code>UK</code>, <code>BD</code>, <code>CA</code>, <code>AU</code>, <code>DE</code>, <code>IN</code>\n` +
                `<b>Example:</b> <code>/fake US</code>`,
                { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
            );
        }

        const isMale = Math.random() >= 0.5;
        const first = pick(isMale ? c.firstM : c.firstF);
        const last = pick(c.last);
        const fullName = `${first} ${last}`;
        const gender = isMale ? 'Male' : 'Female';
        const dob = `${randInt(1978, 2004)}-${String(randInt(1, 12)).padStart(2, '0')}-${String(randInt(1, 28)).padStart(2, '0')}`;
        const place = pick(c.places);
        const street = `${randInt(12, 945)} ${pick(c.streets)}`;
        const zip = place.zip();
        const phone = c.phone();
        const email = `${first.toLowerCase()}.${last.toLowerCase().replace(/[^a-z]/g, '')}${randInt(10, 99)}@example.com`;

        const text =
            `🕵️‍♂️ <b>FAKE IDENTITY GENERATOR</b>  ·  ${c.flag} <code>${code}</code>\n\n` +
            `<blockquote>👤 <b>Name:</b> <code>${escapeHtml(fullName)}</code>\n` +
            `⚥ <b>Gender:</b> ${gender}  ·  🎂 <b>DOB:</b> <code>${dob}</code>\n` +
            `📧 <b>Email:</b> <code>${escapeHtml(email)}</code>\n` +
            `📱 <b>Phone:</b> <code>${escapeHtml(phone)}</code></blockquote>\n\n` +
            `<blockquote>🏠 <b>Street:</b> <code>${escapeHtml(street)}</code>\n` +
            `🏙️ <b>City / State:</b> <code>${escapeHtml(place.city)}</code>, <code>${escapeHtml(place.state)}</code>\n` +
            `📮 <b>ZIP / Post:</b> <code>${escapeHtml(zip)}</code>\n` +
            `🌍 <b>Country:</b> ${escapeHtml(c.name)} ${c.flag}\n` +
            `💵 <b>Currency:</b> ${c.currency}  ·  ⏰ ${c.tz}</blockquote>\n\n` +
            `<i>Testing data only • ${getFooter(bot)}</i>`;

        bot.sendMessage(chatId, text, {
            parse_mode: 'HTML',
            reply_to_message_id: msg.message_id
        });
    });
};
