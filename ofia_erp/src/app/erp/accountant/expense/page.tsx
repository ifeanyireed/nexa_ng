import { redirect } from "next/navigation";

export default function ExpenseIndexPage() {
  redirect("/erp/accountant/expense/requests");
}
