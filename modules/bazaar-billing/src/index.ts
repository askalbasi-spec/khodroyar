import { requireOptionalNativeModule } from "expo-modules-core";

export interface BazaarPurchase {
  productId: string;
  orderId: string;
  purchaseToken: string;
  payload: string;
  purchaseTime: number;
  purchaseState: "PURCHASED" | "REFUNDED" | string;
  dataSignature: string;
}

interface BazaarBillingNative {
  connect(rsaPublicKey: string): Promise<boolean>;
  subscribe(productId: string, payload: string): Promise<BazaarPurchase>;
  purchase(productId: string, payload: string): Promise<BazaarPurchase>;
  getPurchasedProducts(): Promise<BazaarPurchase[]>;
  getActiveSubscriptions(): Promise<BazaarPurchase[]>;
  disconnect(): Promise<void>;
}

/** در Expo Go، وب و iOS ماژول بومی وجود ندارد و مقدار null است. */
export const BazaarBilling = requireOptionalNativeModule<BazaarBillingNative>("BazaarBilling");
