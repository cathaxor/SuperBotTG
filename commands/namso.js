module.exports = (bot) => {
    // কমান্ড: /namso <BIN|MM|YY|CVV> <Amount>
    bot.onText(/^\/namso(?:@[a-zA-Z0-9_]+)?\s+(.+)$/i, async (msg, match) => {
        const chatId = msg.chat.id;
        
        // ইনপুট থেকে BIN এবং Amount আলাদা করা
        let args = match[1].trim().split(/\s+/);
        let inputFormat = args[0]; // যেমন: 453590|12|2028|rnd
        let amount = parseInt(args[1], 10) || 10; 

        if (amount > 20) amount = 20;
        if (amount < 1) amount = 1;

        // ইনপুটকে | দিয়ে ভাগ করা (BIN|MM|YY|CVV)
        let parts = inputFormat.split('|');
        let binInput = parts[0].toLowerCase();
        let monthInput = parts[1] && parts[1].toLowerCase() !== 'rnd' ? parts[1] : 'rnd';
        let yearInput = parts[2] && parts[2].toLowerCase() !== 'rnd' ? parts[2] : 'rnd';
        let cvcInput = parts[3] && parts[3].toLowerCase() !== 'rnd' ? parts[3] : 'rnd';

        if (binInput.length < 6) {
            return bot.sendMessage(chatId, "❌ <b>Invalid format!</b>\nExample: <code>/namso 453590</code> or <code>/namso 453590|12|2028|rnd 10</code>", { parse_mode: 'HTML' });
        }

        const waitMsg = await bot.sendMessage(chatId, `⏳ <b>Generating Namso Cards...</b>`, { parse_mode: 'HTML' });

        try {
            let cards = [];
            
            for (let i = 0; i < amount; i++) {
                // ১. কার্ড জেনারেট
                let card = generateNamsoCard(binInput);
                
                // ২. মাস সেট করা
                let month = monthInput;
                if (month === 'rnd') {
                    month = String(Math.floor(Math.random() * 12) + 1).padStart(2, '0');
                }

                // ৩. বছর সেট করা
                let year = yearInput;
                if (year === 'rnd') {
                    // ২০২৫ থেকে ২০৩২ এর মধ্যে র‍্যান্ডম
                    year = String(new Date().getFullYear() + Math.floor(Math.random() * 7) + 1); 
                }
                // যদি ২ ডিজিটের বছর দেয় (যেমন 28), সেটাকে 2028 বানানো
                if (year.length === 2) year = '20' + year;
                
                // ৪. CVC সেট করা
                let cvc = cvcInput;
                let isAmex = card.startsWith('34') || card.startsWith('37');
                if (cvc === 'rnd') {
                    cvc = isAmex 
                        ? String(Math.floor(1000 + Math.random() * 9000)) 
                        : String(Math.floor(100 + Math.random() * 900));  
                }

                cards.push(`<code>${card}|${month}|${year}|${cvc}</code>`);
            }

            // মেসেজ ডিজাইন
            let text = `💳 <b>ADVANCED NAMSO GEN</b> 💳\n`;
            text += `━━━━━━━━━━━━━━━━━━━━\n`;
            text += `🏦 <b>Format:</b> <code>${inputFormat}</code>\n`;
            text += `🔢 <b>Quantity:</b> ${amount}\n`;
            text += `━━━━━━━━━━━━━━━━━━━━\n\n`;
            text += cards.join('\n');
            text += `\n\n━━━━━━━━━━━━━━━━━━━━\n`;
            text += `⚡ <i>Powered by Abdulla Tech 49</i>`;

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

// ==========================================
// 🧠 NAMSO LUHN ALGORITHM
// ==========================================
function generateNamsoCard(binInput) {
    let format = binInput;
    // Amex 15 ডিজিট, বাকি সব 16 ডিজিট
    let length = (format.startsWith('34') || format.startsWith('37')) ? 15 : 16;
    
    let partial = "";
    
    // BIN এর সাথে 'x' থাকলে র‍্যান্ডম ডিজিট বসাবে, না থাকলে ফিল করবে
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
