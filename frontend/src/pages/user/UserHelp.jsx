import { Link } from "react-router-dom";
import { ChevronDown, Phone } from "lucide-react";
import UserLayout from "../../layouts/UserLayout";
import { Panel } from "../../components/ui/Panel";

const topics = [
    ["Trading", [
        ["How do I buy or sell?", "Choose a stock in Market or Trade. Enter a whole number of shares. Check the estimated total and how much cash you’ll have left. Buy and Sell submit immediately at the current market price. Prices may change before the order goes through."],
        ["What do Set buy max and Set sell max do?", "They set the share count. Set buy max uses your available cash at the current price. Set sell max uses the shares you own. You still need to press Buy or Sell to trade."],
        ["Why can’t I trade?", "The market must be open. You need enough cash to buy, and you can only sell shares you own. If prices or balances are unavailable, retry the update first."],
        ["How do I read price changes?", "The market compares prices with their opening price. The chart in Trade shows the change over the selected time range. Developments can move prices every second for up to two and a half minutes."],
    ]],
    ["Portfolio and scoring", [
        ["How do I win?", "You start with $3,000 in simulated cash. The highest final net worth wins. Add your cash and the live value of your stocks, then subtract unpaid loans including interest."],
        ["What does the gain on a stock mean?", "Your portfolio compares each stock’s current price with your most recent purchase price, multiplied by the shares you own. Your overall return compares net worth with your starting cash."],
        ["Where can I check completed trades?", "History shows what you paid or received, the price per share and how your cash changed. Filter it by stock or order type."],
    ]],
    ["Loans", [
        ["How much can I borrow?", "You can borrow up to $3,000 at any cash balance, one loan at a time. Check the rate and total due before accepting. Rate changes apply only to new loans."],
        ["When do I repay?", "Repay early in Loans or keep enough cash for automatic collection after 15 trading minutes. You’ll get reminders every five trading minutes. Closing the market pauses the timer."],
        ["What if I miss repayment?", "The timer turns negative and you can keep trading. We retry every 15 trading minutes. If a retry fails, the interest doubles. The amount you originally borrowed stays the same."],
    ]],
];

export default function UserHelp() {
    return (
        <UserLayout title="Help">
            <div className="mx-auto max-w-3xl space-y-6">
                <Panel ticks className="p-4 sm:p-5">
                    <h2 className="section-title">Your first trade</h2>
                    <ol className="mt-3 list-decimal space-y-2 pl-6 leading-relaxed marker:text-phosphor">
                        <li>Read the latest <Link to="/user/developments" className="text-phosphor underline">development</Link>.</li>
                        <li>Choose a stock in <Link to="/user" className="text-phosphor underline">Market</Link> and set your share count.</li>
                        <li>Check the cost, then press Buy. See your shares in <Link to="/user/portfolio" className="text-phosphor underline">Portfolio</Link>.</li>
                    </ol>
                </Panel>
                {topics.map(([title, questions]) => <section key={title}>
                    <h2 className="section-title mb-3">{title}</h2>
                    <Panel as="div" className="lines">
                        {questions.map(([question, answer]) => <details key={question} className="group">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 hover:bg-phosphor/5 [&::-webkit-details-marker]:hidden">
                                {question}<ChevronDown className="size-4 shrink-0 text-phosphor group-open:rotate-180" aria-hidden />
                            </summary>
                            <p className="max-w-[72ch] px-4 pb-5 leading-relaxed text-phosphor-mid">{answer}</p>
                        </details>)}
                    </Panel>
                </section>)}
                <a href="tel:03337298886" className="inline-action"><Phone className="size-4" aria-hidden />Call support · 0333-729-8886</a>
            </div>
        </UserLayout>
    );
}
