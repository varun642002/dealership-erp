import { ListSkeleton } from "@/components/accounts/ListSkeleton";

export default function Loading() {
  return <ListSkeleton stats={3} cols={8} />;
}
