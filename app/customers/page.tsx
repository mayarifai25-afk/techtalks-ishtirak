import { db } from "../../Lib-temp/db";
import { customers } from "../../drizzle/schema";
import { desc } from "drizzle-orm";
import { Suspense } from "react";
import Sidebar from "../components/Sidebar";
import "../components/Sidebar.css";

import CustomersClient from "./CustomersClient";

export default function CustomersPage() {
  return (
    <div className="worker-layout">
      <Sidebar />

      <div className="worker-main">
        <Suspense
          fallback={<p className="p-8 text-[#174b9b]">Loading customers...</p>}
        >
          <CustomersContent />
        </Suspense>
      </div>
    </div>
  );
}

async function CustomersContent() {
  const allCustomers = await db
    .select()
    .from(customers)
    .orderBy(desc(customers.registrationDate));

  return <CustomersClient customers={allCustomers} />;
}