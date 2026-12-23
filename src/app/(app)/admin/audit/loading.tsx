import { ListSkeleton } from "@/components/accounts/ListSkeleton";

export default function Loading() {
  return <ListSkeleton stats={0} cols={5} />;
}
