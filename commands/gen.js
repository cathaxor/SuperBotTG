const axios = require('axios');

module.exports = (bot) => {
    bot.onText(/^\/(gen|ccgen)(?:@[a-zA-Z0-9_]+)?\s+(.+)$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        
        let args = match[2].trim().split(/\s+/);
        let binInput = args[0].replace(/\s/g, ''); 
        let amount = parseInt(args[1], 10) || 10; 

        if (amount > 20) amount = 20;
        if (amount < 1) amount = 1;

        if (binInput.length < 6) {
            return bot.sendMessage(chatId, "❌ <b>Invalid BIN format!</b> Provide at least 6 digits.", { parse_mode: 'HTML' });
        }

        const waitMsg = await bot.sendMessage(chatId, `⏳ <b>Generating cards & Checking BIN...</b>`, { parse_mode: 'HTML' });

        const lookupBin = binInput.substring(0, 6).replace(/x/gi, '0');

        let binInfo = {
            scheme: "UNKNOWN",
            type: "UNKNOWN",
            bank: "UNKNOWN",
            country: "Unknown",
            emoji: "🏳️"
        };

        // ==========================================
        // 🔍 MULTI-API BIN LOOKUP SYSTEM
        // ==========================================
        try {
            // API 1: Binlist (Primary)
            const res1 = await axios.get(`https://lookup.binlist.net/${lookupBin}`, { timeout: 30000 });
            if (res1.data) {
                binInfo.scheme = res1.data.scheme ? res1.data.scheme.toUpperCase() : binInfo.scheme;
                binInfo.type = res1.data.type ? res1.data.type.toUpperCase() : binInfo.type;
                binInfo.bank = res1.data.bank && res1.data.bank.name ? res1.data.bank.name.toUpperCase() : binInfo.bank;
                binInfo.country = res1.data.country && res1.data.country.name ? res1.data.country.name : binInfo.country;
                binInfo.emoji = res1.data.country && res1.data.country.emoji ? res1.data.country.emoji : binInfo.emoji;
            }
        } catch (error) {
            console.log("⚠️ Primary BIN API Failed. Trying Backup...");
        }

        // যদি প্রথম API তে ব্যাংক না পাওয়া যায়, তবে দ্বিতীয় API ট্রাই করবে
        if (binInfo.bank === "UNKNOWN" || binInfo.country === "Unknown") {
            try {
                // API 2: Bincodes (Backup)
                const res2 = await axios.get(`https://data.handyapi.com/bin/${lookupBin}`, { timeout: 30000 });
                if (res2.data && res2.data.Status === "SUCCESS") {
                    binInfo.scheme = res2.data.Scheme || binInfo.scheme;
                    binInfo.type = res2.data.Type || binInfo.type;
                    binInfo.bank = res2.data.Issuer || binInfo.bank;
                    binInfo.country = res2.data.Country ? res2.data.Country.Name : binInfo.country;
                    // ইমোজি কনভার্টার (A-Z)
                    if(res2.data.Country && res2.data.Country.A2) {
                        const codePoints = res2.data.Country.A2.toUpperCase().split('').map(char => 127397 + char.charCodeAt());
                        binInfo.emoji = String.fromCodePoint(...codePoints);
                    }
                }
            } catch (error) {
                console.log("⚠️ Backup BIN API also failed.");
            }
        }

        // ==========================================
        // 💳 CARD GENERATOR ALGORITHM
        // ==========================================
        try {
            let cards = [];
            
            for (let i = 0; i < amount; i++) {
                let card = generateLuhnCard(binInput);
                let month = String(Math.floor(Math.random() * 12) + 1).padStart(2, '0');
                let year = String(new Date().getFullYear() + Math.floor(Math.random() * 7) + 1); 
                
                let isAmex = card.startsWith('34') || card.startsWith('37');
                let cvc = isAmex 
                    ? String(Math.floor(1000 + Math.random() * 9000)) 
                    : String(Math.floor(100 + Math.random() * 900));  
                
                cards.push(`<code>${card}|${month}|${year}|${cvc}</code>`);
            }

            // মেসেজ ডিজাইন
            let text = `<b>𝗕𝗜𝗡 ⇾</b> <code>${binInput}</code>\n`;
            text += `<b>𝗔𝗺𝗼𝘂𝗻𝘁 ⇾</b> ${amount}\n\n`;
            text += `${cards.join('\n')}\n\n`;
            text += `<b>𝗜𝗻𝗳𝗼:</b> ${binInfo.scheme} - ${binInfo.type}\n`;
            text += `<b>𝗕𝗮𝗻𝗸:</b> ${binInfo.bank}\n`;
            text += `<b>𝗖𝗼𝘂𝗻𝘁𝗿𝘆:</b> ${binInfo.country} ${binInfo.emoji}`;

            bot.editMessageText(text, { 
                chat_id: chatId, 
                message_id: waitMsg.message_id, 
                parse_mode: 'HTML' 
            });

        } catch (error) {
            console.error(error);
            bot.editMessageText("❌ <b>Error generating cards!</b>", { 
                chat_id: chatId, 
                message_id: waitMsg.message_id, 
                parse_mode: 'HTML' 
            });
        }
    });
};

function generateLuhnCard(binPrefix) {
    let format = binPrefix.toLowerCase();
    let length = (format.startsWith('34') || format.startsWith('37')) ? 15 : 16;
    let partial = "";
    
    for (let i = 0; i < length - 1; i++) {
        if (i < format.length) {
            if (format[i] === 'x') {
                partial += Math.floor(Math.random() * 10);
            } else {
                partial += format[i];
            }
        } else {
            partial += Math.floor(Math.random() * 10);
        }
    }

    let sum = 0;
    let isSecond = true; 
    for (let i = partial.length - 1; i >= 0; i--) {
        let d = parseInt(partial[i], 10);
        if (isSecond) {
            d *= 2;
            if (d > 9) d -= 9;
        }
        sum += d;
        isSecond = !isSecond;
    }
    
    let checkDigit = (10 - (sum % 10)) % 10;
    return partial + checkDigit;
}
