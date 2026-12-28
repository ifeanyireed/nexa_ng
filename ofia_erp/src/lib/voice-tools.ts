import { randomUUID } from "crypto";

export interface VoiceToolDefinition {
  name: string;
  vertical: string;
  description: string;
  sampleArgs: Record<string, any>;
}

export const VOICE_TOOL_CATALOG: VoiceToolDefinition[] = [
  {
    name: "check_inventory",
    vertical: "retail",
    description: "Check live stock availability and approved unit price from Shop inventory.",
    sampleArgs: { query: "Samsung", sku: "" },
  },
  {
    name: "capture_order",
    vertical: "retail",
    description: "Capture a customer order into Shop Orders and log a CRM lead.",
    sampleArgs: {
      customerName: "Chinedu Okafor",
      customerPhone: "+2348031234567",
      sku: "",
      itemTitle: "Retail Item",
      quantity: 1,
      unitPrice: 45000,
      shippingAddress: "14 Admiralty Way, Lekki Phase 1",
    },
  },
  {
    name: "check_room_availability",
    vertical: "hospitality",
    description: "Verify live room availability before confirming any hotel reservation.",
    sampleArgs: { roomType: "Deluxe Suite", checkInDate: "2027-01-15", nights: 2 },
  },
  {
    name: "create_reservation",
    vertical: "hospitality",
    description: "Create a confirmed hotel reservation after live availability verification.",
    sampleArgs: {
      guestName: "Amaka Nwosu",
      guestPhone: "+2348090001111",
      roomType: "Deluxe Suite",
      checkInDate: "2027-01-15",
      slotTime: "14:00",
      totalAmount: 120000,
      airportPickup: true,
    },
  },
  {
    name: "check_doctor_slots",
    vertical: "healthcare",
    description: "Check open clinic appointment slots (enforces non-clinical guardrail).",
    sampleArgs: { doctorOrSpecialty: "General Practice", date: "2027-01-16", reason: "Routine checkup" },
  },
  {
    name: "book_appointment",
    vertical: "healthcare",
    description: "Schedule a clinic or diagnostic appointment (blocks diagnosis/prescription requests).",
    sampleArgs: {
      patientName: "Tunde Bakare",
      patientPhone: "+2348022223333",
      serviceName: "General Consultation",
      slotDate: "2027-01-16",
      slotTime: "10:00",
      reason: "Annual wellness check",
    },
  },
  {
    name: "search_listings",
    vertical: "real_estate",
    description: "Search approved property listings by budget, bedrooms, and location.",
    sampleArgs: { location: "Victoria Island", maxBudget: 25000000, query: "3 bedroom" },
  },
  {
    name: "book_inspection",
    vertical: "real_estate",
    description: "Qualify buyer/tenant budget and schedule a property inspection.",
    sampleArgs: {
      prospectName: "Seyi Adewale",
      prospectPhone: "+2348055556666",
      propertyTitle: "3-Bedroom Apartment, VI",
      budget: 20000000,
      inspectionDate: "2027-01-18",
      inspectionTime: "11:00",
    },
  },
  {
    name: "quote_delivery",
    vertical: "logistics",
    description: "Calculate approved delivery pricing based on zone and parcel weight.",
    sampleArgs: { pickupZone: "Ikeja", dropoffZone: "Lekki", weightKg: 5, express: false },
  },
  {
    name: "book_dispatch",
    vertical: "logistics",
    description: "Create a dispatch pickup & delivery booking for Ofia Mobility/Dispatch.",
    sampleArgs: {
      customerName: "Ibrahim Musa",
      customerPhone: "+2348077778888",
      pickupAddress: "Allen Avenue, Ikeja",
      dropoffAddress: "Admiralty Way, Lekki",
      weightKg: 5,
      quotedAmount: 6500,
    },
  },
  {
    name: "check_parcel_status",
    vertical: "logistics",
    description: "Check live parcel or order fulfillment status by order/waybill number.",
    sampleArgs: { orderNumber: "VO-1001" },
  },
  {
    name: "qualify_service_inquiry",
    vertical: "professional",
    description: "Capture client intake for law, accounting, or consulting firms into CRM.",
    sampleArgs: {
      clientName: "Ngozi Eze",
      company: "Eze & Co Holdings",
      phone: "+2348088889999",
      practiceArea: "Corporate Tax Advisory",
      summary: "Quarterly VAT compliance review",
    },
  },
  {
    name: "get_aec_project_status",
    vertical: "professional",
    description: "Read live AEC project stage, status, and contract progress by project code or title.",
    sampleArgs: { query: "PRJ-" },
  },
  {
    name: "get_aec_pending_rfis",
    vertical: "professional",
    description: "List open/overdue RFIs for an AEC project.",
    sampleArgs: { projectCode: "" },
  },
  {
    name: "transfer_human",
    vertical: "all",
    description: "Initiate warm transfer to the configured human escalation contact.",
    sampleArgs: { reason: "Customer requested senior specialist" },
  },
];

export const HEALTHCARE_CLINICAL_BLOCK_KEYWORDS = [
  "diagnose",
  "diagnosis",
  "prescribe",
  "prescription",
  "dosage",
  "medication",
  "antibiotic",
  "chest pain",
  "bleeding",
  "emergency",
  "unconscious",
  "breathing",
  "overdose",
  "stroke",
  "suicidal",
];

export function checkHealthcareClinicalGuardrail(text: string): {
  blocked: boolean;
  urgentEscalation: boolean;
  reason?: string;
} {
  const lower = (text || "").toLowerCase();
  const urgentWords = ["chest pain", "bleeding", "emergency", "unconscious", "breathing", "overdose", "stroke", "suicidal"];
  for (const uw of urgentWords) {
    if (lower.includes(uw)) {
      return {
        blocked: true,
        urgentEscalation: true,
        reason: `Urgent clinical symptom detected ('${uw}'). Immediate transfer to clinic staff required.`,
      };
    }
  }
  for (const kw of HEALTHCARE_CLINICAL_BLOCK_KEYWORDS) {
    if (lower.includes(kw)) {
      return {
        blocked: true,
        urgentEscalation: false,
        reason: `Clinical restriction: AI cannot diagnose or prescribe ('${kw}'). Transferring to licensed staff.`,
      };
    }
  }
  return { blocked: false, urgentEscalation: false };
}

async function ensureShopOrdersAndBookingsTables(sql: any) {
  await sql`
    CREATE TABLE IF NOT EXISTS shop_orders (
      id VARCHAR(64) PRIMARY KEY,
      order_number VARCHAR(100) NOT NULL UNIQUE,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      customer_name VARCHAR(255) NOT NULL,
      customer_email VARCHAR(255) DEFAULT '',
      customer_phone VARCHAR(50) DEFAULT '',
      items_summary TEXT DEFAULT '',
      item_count INT NOT NULL DEFAULT 1,
      total_amount VARCHAR(100) NOT NULL,
      raw_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      currency VARCHAR(10) NOT NULL DEFAULT 'NGN',
      status VARCHAR(50) NOT NULL DEFAULT 'CONFIRMED',
      payment_status VARCHAR(50) NOT NULL DEFAULT 'PAID',
      payment_method VARCHAR(50) NOT NULL DEFAULT 'CARD',
      delivery_method VARCHAR(50) DEFAULT 'DELIVERY',
      shipping_address TEXT DEFAULT '',
      city VARCHAR(100) DEFAULT '',
      notes TEXT DEFAULT '',
      metadata JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS shop_bookings (
      id VARCHAR(64) PRIMARY KEY,
      booking_number VARCHAR(100) NOT NULL UNIQUE,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      service_id VARCHAR(100) NOT NULL,
      service_name VARCHAR(255) NOT NULL,
      customer_name VARCHAR(255) NOT NULL,
      customer_email VARCHAR(255) DEFAULT '',
      customer_phone VARCHAR(50) DEFAULT '',
      slot_date VARCHAR(50) NOT NULL,
      slot_time VARCHAR(50) NOT NULL,
      total_amount VARCHAR(100) NOT NULL,
      raw_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
      payment_status VARCHAR(50) NOT NULL DEFAULT 'PAID',
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS crm_leads (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(191) NOT NULL,
      company VARCHAR(191) DEFAULT '',
      email VARCHAR(191) DEFAULT '',
      phone VARCHAR(100) DEFAULT '',
      source VARCHAR(100) DEFAULT 'Voice AI',
      score INT DEFAULT 85,
      status VARCHAR(50) DEFAULT 'CURIOUS',
      owner VARCHAR(191) DEFAULT '',
      assigned_rep VARCHAR(191) DEFAULT '',
      value VARCHAR(100) DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;
}

async function logToolCallToSession(
  sql: any,
  tenantSlug: string,
  callSessionId: string | undefined,
  entry: { toolName: string; ok: boolean; summary: string; entityType?: string; entityId?: string }
) {
  if (!callSessionId) return;
  try {
    await sql`
      UPDATE voice_call_sessions
      SET
        tool_calls_json = COALESCE(tool_calls_json, '[]'::jsonb) || ${JSON.stringify([
          { ...entry, timestamp: new Date().toISOString() },
        ])}::jsonb,
        task_completed = CASE WHEN ${entry.ok} THEN TRUE ELSE task_completed END,
        linked_entity_type = COALESCE(NULLIF(${entry.entityType || ""}, ''), linked_entity_type),
        linked_entity_id = COALESCE(NULLIF(${entry.entityId || ""}, ''), linked_entity_id),
        updated_at = NOW()
      WHERE id = ${callSessionId}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;
  } catch {}
}

export async function executeVoiceErpTool(params: {
  sql: any;
  tenantSlug: string;
  toolName: string;
  args: Record<string, any>;
  agentId?: string;
  callSessionId?: string;
}): Promise<Record<string, any>> {
  const { sql, tenantSlug, toolName, args = {}, agentId, callSessionId } = params;

  switch (toolName) {
    case "check_inventory": {
      const q = String(args.query || "").trim();
      const sku = String(args.sku || "").trim();
      let items: any[] = [];
      try {
        items = sku
          ? await sql`
              SELECT sku, product_name, category, current_stock, unit_price
              FROM shop_inventory
              WHERE LOWER(tenant_slug) = ${tenantSlug}
                AND LOWER(sku) = ${sku.toLowerCase()}
              LIMIT 10;
            `
          : await sql`
              SELECT sku, product_name, category, current_stock, unit_price
              FROM shop_inventory
              WHERE LOWER(tenant_slug) = ${tenantSlug}
                AND (${q} = '' OR product_name ILIKE ${`%${q}%`} OR category ILIKE ${`%${q}%`})
              ORDER BY current_stock DESC
              LIMIT 10;
            `;
      } catch {}

      const result = {
        found: items.length,
        items: items.map((i) => ({
          sku: String(i.sku),
          productName: String(i.product_name),
          category: String(i.category || ""),
          inStock: Number(i.current_stock || 0),
          unitPriceNgn: Number(i.unit_price || 0),
        })),
      };
      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Checked inventory (${result.found} matches)`,
      });
      return result;
    }

    case "capture_order": {
      await ensureShopOrdersAndBookingsTables(sql);
      const customerName = String(args.customerName || "Voice Customer").trim();
      const customerPhone = String(args.customerPhone || "").trim();
      const sku = String(args.sku || "").trim();
      const qty = Math.max(1, Number(args.quantity || 1));
      let itemTitle = String(args.itemTitle || "Storefront Item").trim();
      let unitPrice = Math.max(0, Number(args.unitPrice || 0));

      if (sku) {
        try {
          const [inv] = await sql`
            SELECT product_name, unit_price
            FROM shop_inventory
            WHERE LOWER(tenant_slug) = ${tenantSlug}
              AND LOWER(sku) = ${sku.toLowerCase()}
            LIMIT 1;
          `;
          if (inv) {
            itemTitle = String(inv.product_name);
            unitPrice = Number(inv.unit_price || unitPrice);
          }
        } catch {}
      }

      const rawAmount = unitPrice * qty;
      const orderId = `vord_${randomUUID()}`;
      const orderNumber = `VO-${Date.now().toString().slice(-6)}`;
      const shippingAddress = String(args.shippingAddress || "").trim();

      await sql`
        INSERT INTO shop_orders (
          id, order_number, tenant_slug, customer_name, customer_phone,
          items_summary, item_count, total_amount, raw_amount, currency,
          status, payment_status, payment_method, delivery_method, shipping_address, notes, metadata
        ) VALUES (
          ${orderId}, ${orderNumber}, ${tenantSlug}, ${customerName}, ${customerPhone},
          ${`${qty}x ${itemTitle}`}, ${qty}, ${`₦${rawAmount.toLocaleString()}`}, ${rawAmount}, 'NGN',
          'PENDING', 'UNPAID', 'VOICE_ORDER', 'DELIVERY', ${shippingAddress},
          ${`Captured by Voice AI${sku ? ` (SKU: ${sku})` : ""}`},
          ${JSON.stringify({ source: "voice_ai", sku, agentId: agentId || "" })}::jsonb
        );
      `;

      const leadId = `lead_${randomUUID()}`;
      await sql`
        INSERT INTO crm_leads (
          id, tenant_slug, name, phone, source, score, status, value, notes
        ) VALUES (
          ${leadId}, ${tenantSlug}, ${customerName}, ${customerPhone}, 'voice_retail',
          90, 'QUALIFIED', ${String(rawAmount)},
          ${`Voice order ${orderNumber}: ${qty}x ${itemTitle}`}
        );
      `;

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Captured order ${orderNumber} (NGN ${rawAmount.toLocaleString()})`,
        entityType: "order",
        entityId: orderId,
      });

      return { orderId, orderNumber, totalAmount: rawAmount, leadId };
    }

    case "check_room_availability": {
      await ensureShopOrdersAndBookingsTables(sql);
      const checkInDate = String(args.checkInDate || new Date().toISOString().slice(0, 10)).trim();
      const roomType = String(args.roomType || "Standard Room").trim();

      const [bookedRow] = await sql`
        SELECT COUNT(*)::int AS cnt
        FROM shop_bookings
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND slot_date = ${checkInDate}
          AND LOWER(status) <> 'cancelled'
          AND service_name ILIKE ${`%${roomType}%`};
      `;

      const bookedCount = Number(bookedRow?.cnt || 0);
      const defaultCapacity = 5;
      const availableRooms = Math.max(0, defaultCapacity - bookedCount);

      const result = {
        checkInDate,
        roomType,
        bookedCount,
        availableRooms,
        isAvailable: availableRooms > 0,
      };
      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Room availability for ${roomType} on ${checkInDate}: ${availableRooms} free`,
      });
      return result;
    }

    case "create_reservation": {
      await ensureShopOrdersAndBookingsTables(sql);
      const guestName = String(args.guestName || "Hotel Guest").trim();
      const guestPhone = String(args.guestPhone || "").trim();
      const roomType = String(args.roomType || "Deluxe Suite").trim();
      const checkInDate = String(args.checkInDate || new Date().toISOString().slice(0, 10)).trim();
      const slotTime = String(args.slotTime || "14:00").trim();
      const rawAmount = Math.max(0, Number(args.totalAmount || 0));

      const [bookedRow] = await sql`
        SELECT COUNT(*)::int AS cnt
        FROM shop_bookings
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND slot_date = ${checkInDate}
          AND LOWER(status) <> 'cancelled'
          AND service_name ILIKE ${`%${roomType}%`};
      `;
      if (Number(bookedRow?.cnt || 0) >= 5) {
        return {
          confirmed: false,
          error: `No ${roomType} availability remaining for ${checkInDate}.`,
        };
      }

      const bookingId = `vbk_${randomUUID()}`;
      const bookingNumber = `VBK-${Date.now().toString().slice(-6)}`;

      await sql`
        INSERT INTO shop_bookings (
          id, booking_number, tenant_slug, service_id, service_name,
          customer_name, customer_phone, slot_date, slot_time,
          total_amount, raw_amount, status, payment_status, notes
        ) VALUES (
          ${bookingId}, ${bookingNumber}, ${tenantSlug}, 'hotel_room', ${roomType},
          ${guestName}, ${guestPhone}, ${checkInDate}, ${slotTime},
          ${`₦${rawAmount.toLocaleString()}`}, ${rawAmount}, 'CONFIRMED', 'PENDING',
          ${args.airportPickup ? "Includes airport pickup request" : "Booked via AI Hotel Receptionist"}
        );
      `;

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Reservation ${bookingNumber} created for ${guestName}`,
        entityType: "booking",
        entityId: bookingId,
      });

      return { confirmed: true, bookingId, bookingNumber, checkInDate, roomType };
    }

    case "check_doctor_slots": {
      const guardrail = checkHealthcareClinicalGuardrail(
        `${String(args.reason || "")} ${String(args.notes || "")}`
      );
      if (guardrail.blocked) {
        await logToolCallToSession(sql, tenantSlug, callSessionId, {
          toolName,
          ok: false,
          summary: guardrail.reason || "Clinical guardrail triggered",
        });
        return {
          guardrailTriggered: true,
          action: "transfer_human",
          urgentEscalation: guardrail.urgentEscalation,
          message: guardrail.reason,
        };
      }

      await ensureShopOrdersAndBookingsTables(sql);
      const date = String(args.date || new Date().toISOString().slice(0, 10)).trim();
      const rows = await sql`
        SELECT slot_time
        FROM shop_bookings
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND slot_date = ${date}
          AND LOWER(status) <> 'cancelled';
      `;
      const taken = new Set((rows || []).map((r: any) => String(r.slot_time)));
      const allSlots = ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00"];
      const openSlots = allSlots.filter((s) => !taken.has(s));

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Found ${openSlots.length} open clinic slots on ${date}`,
      });
      return { date, doctorOrSpecialty: args.doctorOrSpecialty || "General", openSlots };
    }

    case "book_appointment": {
      const guardrail = checkHealthcareClinicalGuardrail(
        `${String(args.reason || "")} ${String(args.notes || "")}`
      );
      if (guardrail.blocked) {
        await logToolCallToSession(sql, tenantSlug, callSessionId, {
          toolName,
          ok: false,
          summary: guardrail.reason || "Clinical guardrail triggered",
        });
        return {
          guardrailTriggered: true,
          action: "transfer_human",
          urgentEscalation: guardrail.urgentEscalation,
          message: guardrail.reason,
        };
      }

      await ensureShopOrdersAndBookingsTables(sql);
      const bookingId = `vapt_${randomUUID()}`;
      const bookingNumber = `VAPT-${Date.now().toString().slice(-6)}`;
      const slotDate = String(args.slotDate || new Date().toISOString().slice(0, 10)).trim();
      const slotTime = String(args.slotTime || "10:00").trim();
      const serviceName = String(args.serviceName || "Consultation").trim();
      const patientName = String(args.patientName || "Client").trim();
      const patientPhone = String(args.patientPhone || "").trim();

      await sql`
        INSERT INTO shop_bookings (
          id, booking_number, tenant_slug, service_id, service_name,
          customer_name, customer_phone, slot_date, slot_time,
          total_amount, raw_amount, status, payment_status, notes
        ) VALUES (
          ${bookingId}, ${bookingNumber}, ${tenantSlug}, 'clinic_appointment', ${serviceName},
          ${patientName}, ${patientPhone}, ${slotDate}, ${slotTime},
          '₦0', 0, 'CONFIRMED', 'PENDING',
          ${`Scheduled via AI Receptionist (${String(args.reason || "Appointment")})`}
        );
      `;

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Booked appointment ${bookingNumber} on ${slotDate} ${slotTime}`,
        entityType: "booking",
        entityId: bookingId,
      });
      return { booked: true, bookingId, bookingNumber, slotDate, slotTime };
    }

    case "search_listings": {
      const q = String(args.query || args.location || "").trim();
      const maxBudget = Number(args.maxBudget || 0);
      let listings: any[] = [];
      try {
        listings = await sql`
          SELECT sku, product_name, category, unit_price, current_stock
          FROM shop_inventory
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND current_stock > 0
            AND (${q} = '' OR product_name ILIKE ${`%${q}%`} OR category ILIKE ${`%${q}%`})
            AND (${maxBudget} <= 0 OR unit_price <= ${maxBudget})
          LIMIT 10;
        `;
      } catch {}

      const kbRows = await sql`
        SELECT id, title, content_text
        FROM voice_knowledge_sources
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND source_type = 'listing_feed'
          AND is_active = TRUE
        LIMIT 5;
      `;

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Searched listings (${listings.length} inventory + ${kbRows.length} feeds)`,
      });
      return {
        listings: listings.map((l) => ({
          sku: String(l.sku),
          title: String(l.product_name),
          priceNgn: Number(l.unit_price || 0),
        })),
        feeds: (kbRows || []).map((k: any) => ({ title: String(k.title), details: String(k.content_text) })),
      };
    }

    case "book_inspection": {
      await ensureShopOrdersAndBookingsTables(sql);
      const prospectName = String(args.prospectName || "Property Prospect").trim();
      const prospectPhone = String(args.prospectPhone || "").trim();
      const propertyTitle = String(args.propertyTitle || "Property Viewing").trim();
      const inspectionDate = String(args.inspectionDate || new Date().toISOString().slice(0, 10)).trim();
      const inspectionTime = String(args.inspectionTime || "11:00").trim();
      const budget = Number(args.budget || 0);

      const leadId = `lead_${randomUUID()}`;
      await sql`
        INSERT INTO crm_leads (
          id, tenant_slug, name, phone, source, score, status, value, notes
        ) VALUES (
          ${leadId}, ${tenantSlug}, ${prospectName}, ${prospectPhone}, 'voice_real_estate',
          88, 'QUALIFIED', ${String(budget)},
          ${`Property inspection requested for ${propertyTitle} on ${inspectionDate} ${inspectionTime}`}
        );
      `;

      const bookingId = `vinsp_${randomUUID()}`;
      const bookingNumber = `VINSP-${Date.now().toString().slice(-6)}`;
      await sql`
        INSERT INTO shop_bookings (
          id, booking_number, tenant_slug, service_id, service_name,
          customer_name, customer_phone, slot_date, slot_time,
          total_amount, raw_amount, status, payment_status, notes
        ) VALUES (
          ${bookingId}, ${bookingNumber}, ${tenantSlug}, 'property_inspection', ${propertyTitle},
          ${prospectName}, ${prospectPhone}, ${inspectionDate}, ${inspectionTime},
          '₦0', 0, 'CONFIRMED', 'PENDING', ${`Budget: NGN ${budget.toLocaleString()}`}
        );
      `;

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Booked inspection ${bookingNumber} + qualified CRM lead`,
        entityType: "booking",
        entityId: bookingId,
      });
      return { bookingId, bookingNumber, leadId, inspectionDate, inspectionTime };
    }

    case "quote_delivery": {
      const pickupZone = String(args.pickupZone || "Mainland").trim();
      const dropoffZone = String(args.dropoffZone || "Island").trim();
      const weightKg = Math.max(1, Number(args.weightKg || 1));
      const express = Boolean(args.express);
      const baseFee = pickupZone.toLowerCase() === dropoffZone.toLowerCase() ? 2500 : 4500;
      const weightFee = weightKg * 400;
      const expressFee = express ? 2000 : 0;
      const estimatedNgn = baseFee + weightFee + expressFee;

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Quoted delivery ${pickupZone} -> ${dropoffZone} (${weightKg}kg): NGN ${estimatedNgn}`,
      });
      return {
        pickupZone,
        dropoffZone,
        weightKg,
        express,
        estimatedNgn,
        etaWindow: express ? "2-4 hours" : "Same day / 24 hours",
      };
    }

    case "book_dispatch": {
      await ensureShopOrdersAndBookingsTables(sql);
      const customerName = String(args.customerName || "Dispatch Caller").trim();
      const customerPhone = String(args.customerPhone || "").trim();
      const pickupAddress = String(args.pickupAddress || "").trim();
      const dropoffAddress = String(args.dropoffAddress || "").trim();
      const quotedAmount = Math.max(0, Number(args.quotedAmount || 4500));

      const orderId = `vdsp_${randomUUID()}`;
      const orderNumber = `VDSP-${Date.now().toString().slice(-6)}`;

      await sql`
        INSERT INTO shop_orders (
          id, order_number, tenant_slug, customer_name, customer_phone,
          items_summary, item_count, total_amount, raw_amount, currency,
          status, payment_status, payment_method, delivery_method, shipping_address, notes
        ) VALUES (
          ${orderId}, ${orderNumber}, ${tenantSlug}, ${customerName}, ${customerPhone},
          ${`Parcel Pickup: ${pickupAddress}`}, 1, ${`₦${quotedAmount.toLocaleString()}`}, ${quotedAmount}, 'NGN',
          'PENDING', 'UNPAID', 'VOICE_DISPATCH', 'DISPATCH', ${dropoffAddress},
          ${`Voice AI Dispatch: ${pickupAddress} -> ${dropoffAddress}`}
        );
      `;

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Booked dispatch ${orderNumber} to ${dropoffAddress}`,
        entityType: "dispatch",
        entityId: orderId,
      });
      return { booked: true, orderId, waybillNumber: orderNumber, quotedAmount };
    }

    case "check_parcel_status": {
      await ensureShopOrdersAndBookingsTables(sql);
      const orderNumber = String(args.orderNumber || args.trackingCode || "").trim();
      if (!orderNumber) {
        return { found: false, error: "orderNumber or trackingCode is required" };
      }
      const rows = await sql`
        SELECT id, order_number, status, payment_status, shipping_address, total_amount, created_at
        FROM shop_orders
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND UPPER(order_number) = ${orderNumber.toUpperCase()}
        LIMIT 1;
      `;
      if (!rows || rows.length === 0) {
        return { found: false, orderNumber, message: "No matching order or waybill found." };
      }
      const o = rows[0];
      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Checked status for ${o.order_number}: ${o.status}`,
      });
      return {
        found: true,
        orderNumber: String(o.order_number),
        status: String(o.status),
        paymentStatus: String(o.payment_status),
        shippingAddress: String(o.shipping_address || ""),
        totalAmount: String(o.total_amount),
      };
    }

    case "qualify_service_inquiry": {
      await ensureShopOrdersAndBookingsTables(sql);
      const clientName = String(args.clientName || "Prospective Client").trim();
      const company = String(args.company || "").trim();
      const phone = String(args.phone || "").trim();
      const practiceArea = String(args.practiceArea || "General Advisory").trim();
      const summary = String(args.summary || "").trim();

      const leadId = `lead_${randomUUID()}`;
      await sql`
        INSERT INTO crm_leads (
          id, tenant_slug, name, company, phone, source, score, status, notes
        ) VALUES (
          ${leadId}, ${tenantSlug}, ${clientName}, ${company}, ${phone},
          'voice_professional', 85, 'QUALIFIED',
          ${`Practice Area: ${practiceArea} | ${summary}`}
        );
      `;

      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Qualified professional inquiry for ${clientName} (${practiceArea})`,
        entityType: "lead",
        entityId: leadId,
      });
      return { qualified: true, leadId, practiceArea };
    }

    case "get_aec_project_status": {
      const q = String(args.query || "").trim();
      const rows = await sql`
        SELECT code, title, client_name, discipline, current_stage, status
        FROM aec_projects
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND (${q === ""} OR LOWER(code) LIKE ${`%${q.toLowerCase()}%`} OR LOWER(title) LIKE ${`%${q.toLowerCase()}%`})
        ORDER BY updated_at DESC
        LIMIT 5;
      `;
      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Looked up AEC project status (${rows?.length || 0} match(es))`,
      });
      return { found: (rows?.length || 0) > 0, projects: rows || [] };
    }

    case "get_aec_pending_rfis": {
      const projectCode = String(args.projectCode || "").trim().toLowerCase();
      const rows = await sql`
        SELECT r.rfi_no, r.subject, r.status, r.due_date, p.code AS project_code
        FROM aec_rfis r
        LEFT JOIN aec_projects p ON p.id = r.project_id AND LOWER(p.tenant_slug) = LOWER(r.tenant_slug)
        WHERE LOWER(r.tenant_slug) = ${tenantSlug}
          AND r.status IN ('open', 'under_review', 'overdue')
          AND (${projectCode === ""} OR LOWER(p.code) = ${projectCode})
        ORDER BY r.due_date ASC NULLS LAST
        LIMIT 8;
      `;
      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Checked pending AEC RFIs (${rows?.length || 0} open)`,
      });
      return { count: rows?.length || 0, rfis: rows || [] };
    }

    case "transfer_human": {
      let transferTo = "";
      let role = "manager";
      if (agentId) {
        const rows = await sql`
          SELECT escalation_phone, escalation_role
          FROM voice_agents
          WHERE id = ${agentId}
            AND LOWER(tenant_slug) = ${tenantSlug}
          LIMIT 1;
        `;
        if (rows && rows.length > 0) {
          transferTo = String(rows[0].escalation_phone || "");
          role = String(rows[0].escalation_role || "manager");
        }
      }
      if (callSessionId) {
        await sql`
          UPDATE voice_call_sessions
          SET transferred_to_human = TRUE, outcome = 'escalated', updated_at = NOW()
          WHERE id = ${callSessionId}
            AND LOWER(tenant_slug) = ${tenantSlug};
        `.catch(() => null);
      }
      await logToolCallToSession(sql, tenantSlug, callSessionId, {
        toolName,
        ok: true,
        summary: `Transfer initiated to ${role}${transferTo ? ` (${transferTo})` : ""}`,
      });
      return {
        status: "transfer_initiated",
        role,
        transferTo: transferTo || "configured_escalation_desk",
        reason: String(args.reason || "Caller requested human specialist"),
      };
    }

    default:
      throw new Error(`Unsupported Voice ERP tool: ${toolName}`);
  }
}
