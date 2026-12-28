import { count, money, signedMoney, signedPercent } from "./format";

// The preview and the file use the very same pixels, including embedded
// lettering, so downloading on a phone never captures scaled controls.
export async function performanceCard(result) {
    const logo = new Image();
    logo.src = "/logo.svg";
    await Promise.all([
        logo.decode(),
        document.fonts.load('700 60px "Commit Mono"'),
        document.fonts.load('400 42px "Commit Mono"'),
        document.fonts.load('700 84px "Doto Variable"'),
    ]);
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1500;
    const ctx = canvas.getContext("2d");
    const ink = "#07100b", light = "#e2faec", green = "#57f68d", faded = "#9ec9ae";
    const signal = result.profit > 0 ? green : result.profit < 0 ? "#ff9185" : light;
    const rect = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
    };
    const text = (value, x, y, size, color = light, align = "left", maxWidth = 1010, weight = 400, family = "Commit Mono") => {
        ctx.font = `${weight} ${size}px "${family}", monospace`;
        ctx.textAlign = align;
        ctx.fillStyle = color;
        ctx.fillText(value, x, y, maxWidth);
    };
    const line = y => rect(90, y, 1020, 3, "#29593c");
    rect(0, 0, 1200, 1500, ink);
    ctx.strokeStyle = "#316844";
    ctx.lineWidth = 3;
    ctx.strokeRect(35, 35, 1130, 1430);
    for (const x of [35, 1165]) for (const y of [35, 1465]) {
        rect(x - 3, y - 3, x === 35 ? 44 : -38, 7, green);
        rect(x - 3, y - 3, 7, y === 35 ? 44 : -38, green);
    }

    ctx.drawImage(logo, 88, 82, 80, 80);
    text("DELTA", 185, 150, 84, green, "left", 330, 700, "Doto Variable");
    const date = new Date(result.endedAt).toLocaleDateString("en-GB", {
        day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    });
    text(date, 1110, 138, 42, faded, "right");
    line(200);
    const name = result.fullName.trim().replace(/\s+/g, " ");
    const letters = Array.from(name);
    if (letters.length <= 25) {
        text(name, 600, 334, 74, light, "center", 1000, 700);
    } else {
        const half = Math.ceil(letters.length / 2);
        const space = letters.findIndex((letter, i) => i >= half - 6 && i <= half + 6 && letter === " ");
        const at = space > 0 ? space : half;
        text(letters.slice(0, at).join(""), 600, 285, 57, light, "center", 1010, 700);
        text(letters.slice(at).join("").trim(), 600, 355, 57, light, "center", 1010, 700);
    }
    rect(37, 410, 1126, 378, "#0f2117");
    text("Final net worth", 600, 496, 46, faded, "center");
    text(money(result.netWorth), 600, 646, 148, light, "center", 1020, 700);
    const percent = signedPercent(result.profit / result.startingCash * 100);
    text(`${result.profit < 0 ? "Loss" : result.profit > 0 ? "Profit" : "Return"}  ${signedMoney(result.profit)}  (${percent})`,
        600, 735, 48, signal, "center", 1010, 700);

    for (const [i, [label, amount]] of [
        ["Cash", result.cash], ["Holdings value", result.holdings], ["Outstanding debt", result.debt],
    ].entries()) {
        const y = 890 + i * 102;
        text(label, 90, y, 44, faded);
        text(money(amount), 1110, y, 48, light, "right", 555, 700);
    }
    line(1150);
    text("Buys", 90, 1243, 40, faded);
    text("Sells", 410, 1243, 40, faded);
    text("Total traded", 1110, 1243, 40, faded, "right");
    text(count(result.buys), 90, 1320, 55, light, "left", 270, 700);
    text(count(result.sells), 410, 1320, 55, light, "left", 230, 700);
    text(money(result.traded), 1110, 1320, 55, light, "right", 440, 700);
    text("TRADING PERFORMANCE", 600, 1420, 33, green, "center");

    return new Promise((resolve, reject) => canvas.toBlob(blob =>
        blob ? resolve(blob) : reject(new Error("Could not generate the card.")), "image/png"));
}
