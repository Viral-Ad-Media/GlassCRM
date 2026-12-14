import { z } from "zod";
import {
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";

const text = z.string().trim().min(1).max(200);
export const inquiryInput = z
  .object({
    name: text,
    company: text,
    email: z
      .email()
      .max(254)
      .transform((email) => email.toLowerCase()),
    phone: z.string().trim().min(1).max(40).optional(),
    phoneCountry: z.string().length(2).optional(),
    message: z.string().trim().min(1).max(1500),
    source: z
      .string()
      .trim()
      .max(60)
      .regex(/^[a-z0-9 _-]*$/i)
      .optional(),
  })
  .strict()
  .transform((input, context) => {
    if (!input.phone && !input.phoneCountry) return input;
    const country = input.phoneCountry as CountryCode | undefined;
    const phone =
      input.phone && country && isSupportedCountry(country)
        ? parsePhoneNumberFromString(input.phone, {
            defaultCountry: country,
            extract: false,
          })
        : undefined;
    if (
      !country ||
      !phone ||
      phone.ext ||
      !phone.isPossible() ||
      phone.countryCallingCode !== getCountryCallingCode(country) ||
      (phone.country && phone.country !== country)
    ) {
      context.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Choose the phone number’s country and enter a valid number.",
      });
      return z.NEVER;
    }
    return { ...input, phone: phone.number };
  });
export type InquiryInput = z.infer<typeof inquiryInput>;
