import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useMarketStore } from "../../store/useMarketStore";
import UserLayout from "../../layouts/UserLayout";
import { Panel } from "../../components/ui/Panel";
import { SkeletonRows } from "../../components/ui/Feedback";
import { Notice, Refresh } from "../../components/user/ParticipantTools";
import { dateTime } from "../../lib/format";

export default function UserDevelopmentView() {
    const { devId } = useParams();
    const items = useMarketStore(s => s.devs);
    const loading = useMarketStore(s => s.isDevsLoading);
    const failed = useMarketStore(s => s.newsError);
    const refresh = useMarketStore(s => s.fetchAllDev);
    const article = items.find(item => item._id === devId && item.posted);
    const timestamp = article?.publishedAt ?? article?.createdAt;
    return (
        <UserLayout title="Development" actions={<Link className="inline-action" to="/user/developments">
            <ArrowLeft aria-hidden className="size-4" />All news
        </Link>}>
            <Panel as="article" className="mx-auto max-w-3xl">
                {!article ? loading ? <SkeletonRows rows={4} /> : failed ? <Notice title="Couldn’t load this development">
                    <Refresh onClick={refresh} />
                </Notice> : <Notice title="This development isn’t available" to="/user/developments" action="See published developments" /> :
                    <>
                        <div className="space-y-4 p-5 sm:p-8">
                            <h2 className="break-words text-xl font-bold tracking-tight sm:text-2xl">{article.title}</h2>
                            <p className="text-xs leading-relaxed text-signal-cyan">Published {dateTime(timestamp)}
                                {article.updatedAt > timestamp && dateTime(article.updatedAt) !== dateTime(timestamp) && ` · Updated ${dateTime(article.updatedAt)}`}
                            </p>
                            <p className="whitespace-pre-wrap break-words text-base leading-7">{article.content}</p>
                        </div>
                        <div className="border-t border-phosphor/20 px-5 py-3 sm:px-8">
                            <Link className="inline-action" to="/user">See prices and trade <ArrowRight aria-hidden className="size-4" /></Link>
                        </div>
                    </>}
            </Panel>
        </UserLayout>
    );
}
