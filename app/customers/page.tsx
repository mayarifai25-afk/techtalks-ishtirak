import { db } from "../../Lib-temp/db";
import { customers } from "../../drizzle/schema";
import { desc } from "drizzle-orm";
import { Suspense } from "react";

import CustomersClient from "./CustomersClient";
export default function CustomersPage() {
  return (
    <Suspense fallback={<p className="p-8 text-[#174b9b]">Loading customers...</p>}>
      <CustomersContent />
    </Suspense>
  );
}

async function CustomersContent() {
  const allCustomers = await db
    .select()
    .from(customers)
    .orderBy(desc(customers.registrationDate));

  return <CustomersClient customers={allCustomers} />;
}
