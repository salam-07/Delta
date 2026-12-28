import { lazy, Suspense } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import UserLayout from "../../layouts/UserLayout";
import { useMarketStore } from "../../store/useMarketStore";
import { Panel } from "../../components/ui/Panel";
import { SkeletonRows } from "../../components/ui/Feedback";
import OrderTicket from "../../components/user/OrderTicket";
import { Notice } from "../../components/user/ParticipantTools";
import { money, priceChange, signedMoney, signedPercent } from "../../lib/format";

const PriceChart = lazy(() => import("../../components/PriceChart"));

export default function UserTrade() {
    const [params, setParams] = useSearchParams();
    const { state } = useLocation();
    const stocks = useMarketStore(s => s.stocks);
    const loading = useMarketStore(s => s.isStocksLoading);
    const error = useMarketStore(s => s.stocksError);
    const id = params.get("stock");
    const stock = id ? stocks.find(item => item._id === id) : stocks[0];
    const change = priceChange(stock);
    const picker = stocks.length > 0 && (
        <select className="control !w-[min(66vw,24rem)] cursor-pointer" aria-label="Stock" value={stock?._id ?? ""}
            onChange={e => setParams({ stock: e.target.value }, { replace: true })}>
            {!stock && <option value="" disabled>Choose a stock</option>}
            {stocks.map(item => <option key={item._id} value={item._id}>{item.ticker} — {item.name}</option>)}
        </select>
    );
    return (
        <UserLayout title="Trade" actions={picker}>
            {!stock ? loading ? <SkeletonRows /> :
                <Notice title={error ? "Prices unavailable" : stocks.length ? "This stock is no longer listed" : "No stocks listed yet"}
                    to="/user" action="View market" /> :
                <div className="grid items-start gap-4 min-[880px]:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
                    <Panel className="min-w-0">
                        <div className="section-bar">
                            <h2 className="section-title">{stock.ticker} · {money(stock.price)}</h2>
                            <p className="text-xs text-phosphor-mid">Open {money(stock.openingPrice)}
                                {change.absolute != null && <span className={change.absolute < 0 ? "loss" : change.absolute > 0 ? "gain" : "text-phosphor-mid"}> ({signedMoney(change.absolute)}<span className="min-[880px]:hidden"> · {signedPercent(change.percent)}</span>)</span>}
                            </p>
                        </div>
                        <div className="px-2 py-3 sm:px-4">
                            <Suspense fallback={<SkeletonRows />}>
                                <PriceChart key={stock._id} stockId={stock._id} height="clamp(8rem, 18dvh, 11rem)" className="participant-plot" />
                            </Suspense>
                        </div>
                    </Panel>
                    <Panel ticks className="min-w-0 min-[880px]:row-span-2">
                        <OrderTicket key={stock._id} stock={stock} initialShares={state?.stock === stock._id ? state.shares : "1"} />
                    </Panel>
                    {stock.companyInfo && <details className="panel min-w-0 p-4">
                        <summary className="cursor-pointer">About {stock.name}</summary>
                        <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-phosphor-mid">{stock.companyInfo}</p>
                    </details>}
                </div>}
        </UserLayout>
    );
}
