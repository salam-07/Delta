import UserLayout from "../../layouts/UserLayout";
import UserStockTable from "../../components/user/UserStockTable";
import { LatestDevelopment } from "../../components/user/UserDevTable";
import { Refresh } from "../../components/user/ParticipantTools";
import { useMarketStore } from "../../store/useMarketStore";
import { useTradeStore } from "../../store/useTradeStore";

export default function UserHome() {
    const fetchStocks = useMarketStore(s => s.fetchAllStocks);
    const fetchNews = useMarketStore(s => s.fetchAllDev);
    const busy = useMarketStore(s => s.isStocksLoading || s.isDevsLoading);
    const refresh = useTradeStore(s => s.refreshAccount);
    return (
        <UserLayout title="Market" actions={<Refresh busy={busy} onClick={() => { fetchStocks(); fetchNews(); refresh(); }} />}>
            <div className="space-y-5">
                <LatestDevelopment />
                <UserStockTable />
            </div>
        </UserLayout>
    );
}
