import { db } from "../../Lib-temp/db";
import { customers } from "../../drizzle/schema";
import { desc } from "drizzle-orm";
import { Suspense } from "react";

import "./Customers.css";

export default function CustomersPage() {
  return (
    <Suspense fallback={<p>Loading customers...</p>}>
      <CustomersContent />
    </Suspense>
  );
}

async function CustomersContent() {
  const newCustomers = await db
    .select()
    .from(customers)
    .orderBy(desc(customers.registrationDate))
    .limit(10);

  return (
    <main className="customers-page">
      <h1>New Customers</h1>

      {newCustomers.length === 0 ? (
        <p>No customers found.</p>
      ) : (
        <div className="customers-list">
          {newCustomers.map((customer) => (
            <div className="customer-card" key={customer.id}>
              <h2>{customer.fullName}</h2>
              <p>Phone: {customer.phone}</p>
              <p>Address: {customer.address}</p>
              <p>Area: {customer.area}</p>
              <p>Status: {customer.customerStatus}</p>
              <p>
                Registration Date:{" "}
                {new Date(customer.registrationDate).toLocaleDateString()}
              </p>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}