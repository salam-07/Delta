import UserDevTable from "../../components/user/UserDevTable";
import { Refresh } from "../../components/user/ParticipantTools";
import UserLayout from "../../layouts/UserLayout";
import { useMarketStore } from "../../store/useMarketStore";

export default function UserDevelopments() {
    const loading = useMarketStore(s => s.isDevsLoading);
    const refresh = useMarketStore(s => s.fetchAllDev);
    return (
        <UserLayout title="Developments" actions={<Refresh busy={loading} onClick={refresh} />}>
            <UserDevTable />
        </UserLayout>
    );
}
