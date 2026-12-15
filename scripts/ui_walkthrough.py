"""Drive the ATM UI in a real (headless) browser and save screenshots to docs/screenshots.

Usage:  python scripts/ui_walkthrough.py [base_url]     (needs: pip install playwright && playwright install chromium)
"""
import os
import sys

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
OUT = os.path.join(os.path.dirname(__file__), "..", "docs", "screenshots")
os.makedirs(OUT, exist_ok=True)


def shot(page, name):
    page.wait_for_timeout(450)  # let screen transitions finish
    page.screenshot(path=os.path.join(OUT, f"{name}.png"))
    print("saved", name)


def type_digits(page, digits):
    for d in digits:
        page.click(f'.key[data-key="{d}"]')


def run(viewport, prefix):
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chromium")
        page = browser.new_page(viewport=viewport)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(m.text))
        page.goto(BASE)
        page.wait_for_timeout(600)
        shot(page, f"{prefix}01-welcome")

        # Wrong PIN twice, then correct.
        page.click("#demo-card")
        expect(page.locator(".scr-title")).to_have_text("Enter your PIN", timeout=5000)
        page.wait_for_timeout(300)
        type_digits(page, "99")
        shot(page, f"{prefix}02-pin-entry")
        type_digits(page, "99")
        page.click('.key[data-key="enter"]')
        expect(page.locator(".msg-error")).to_contain_text("Incorrect PIN — 2 attempts remaining")
        shot(page, f"{prefix}03-wrong-pin")
        page.keyboard.type("1234")
        page.keyboard.press("Enter")
        expect(page.locator(".scr-title")).to_have_text("Main menu")
        shot(page, f"{prefix}04-menu")

        page.click('.side-btn[data-slot="L1"]')
        expect(page.locator(".scr-title")).to_have_text("Balance Inquiry")
        shot(page, f"{prefix}05-balance")

        page.click('.side-btn[data-slot="L4"]')
        expect(page.locator(".scr-title")).to_have_text("Withdraw Cash")
        shot(page, f"{prefix}06-withdraw")
        page.click('.side-btn[data-slot="R3"]')  # other amount
        type_digits(page, "750")
        page.click('.key[data-key="enter"]')
        expect(page.locator(".msg-error")).to_contain_text("Maximum withdrawal is 500 TL")
        page.click('.key[data-key="clear"]')
        type_digits(page, "120")
        page.click('.key[data-key="enter"]')
        expect(page.locator(".msg-error")).to_contain_text("Please enter a multiple of 50")
        shot(page, f"{prefix}07-not-multiple")
        page.click('.key[data-key="clear"]')
        type_digits(page, "20")
        page.click('.key[data-key="enter"]')
        expect(page.locator(".msg-error")).to_contain_text("Minimum withdrawal is 50 TL")
        page.click('.key[data-key="clear"]')
        type_digits(page, "350")
        page.click('.key[data-key="enter"]')
        expect(page.locator(".scr-title")).to_have_text("350 ₺ — choose your notes")
        shot(page, f"{prefix}08-note-choice")
        page.click('.side-btn[data-slot="L4"]')  # large notes
        expect(page.locator(".scr-title")).to_have_text("Please take your cash", timeout=12000)
        expect(page.locator("#cash .note")).to_have_count(3)
        page.wait_for_timeout(900)
        shot(page, f"{prefix}09-take-cash")
        page.click("#cash")
        expect(page.locator(".scr-title")).to_have_text("Please take your card", timeout=5000)
        page.wait_for_timeout(500)
        shot(page, f"{prefix}10-take-card")
        expect(page.locator(".scr-title")).to_have_text("Welcome to Demo Bank", timeout=8000)

        # History shows the new withdrawal.
        page.click("#demo-card")
        expect(page.locator(".scr-title")).to_have_text("Enter your PIN", timeout=5000)
        page.keyboard.type("1234")
        page.keyboard.press("Enter")
        expect(page.locator(".scr-title")).to_have_text("Main menu")
        page.click('.side-btn[data-slot="R1"]')
        expect(page.locator(".scr-title")).to_have_text("Transaction History")
        expect(page.locator(".history tbody tr").first).to_contain_text("Withdrawal")
        expect(page.locator(".history tbody tr").first).to_contain_text("350.00 ₺")
        expect(page.locator(".history tbody tr").first).to_contain_text("200 ₺ × 1 · 100 ₺ × 1 · 50 ₺ × 1")
        shot(page, f"{prefix}11-history")
        page.click('.side-btn[data-slot="R4"]')  # main menu
        page.click('.side-btn[data-slot="R4"]')  # exit
        expect(page.locator(".scr-title")).to_have_text("Welcome to Demo Bank", timeout=8000)

        # Custom PIN + 3 wrong attempts -> card ejected.
        page.fill("#custom-pin", "5678")
        page.click("#pin-save")
        expect(page.locator("#bar-pin")).to_have_text("5678")
        shot(page, f"{prefix}12-custom-pin")
        page.click("#demo-card")
        expect(page.locator(".scr-title")).to_have_text("Enter your PIN", timeout=5000)
        for _ in range(3):
            page.keyboard.type("1234")
            page.keyboard.press("Enter")
            page.wait_for_timeout(400)
        expect(page.locator(".msg-error")).to_contain_text("PIN limit reached")
        shot(page, f"{prefix}13-pin-limit")
        expect(page.locator(".scr-title")).to_have_text("Welcome to Demo Bank", timeout=10000)
        page.click("#demo-card")
        expect(page.locator(".scr-title")).to_have_text("Enter your PIN", timeout=5000)
        page.keyboard.type("5678")
        page.keyboard.press("Enter")
        expect(page.locator(".scr-title")).to_have_text("Main menu")

        # Turkish: the language switch redraws the current screen, then a full withdrawal in Turkish.
        page.click('.lang-switch [data-lang="tr"]')
        expect(page.locator(".scr-title")).to_have_text("Ana menü")
        expect(page.locator('.key[data-key="enter"] span')).to_have_text("ONAY")
        page.click('.side-btn[data-slot="L2"]')
        expect(page.locator(".scr-title")).to_have_text("Para Çekme")
        page.click('.side-btn[data-slot="R1"]')  # 300 TL
        expect(page.locator(".scr-title")).to_have_text("300 ₺ — banknot seçiniz")
        page.click('.side-btn[data-slot="R4"]')  # mixed notes
        expect(page.locator("#note-count")).to_contain_text("Banknotlarınız sayılıyor", timeout=5000)
        expect(page.locator(".scr-title")).to_have_text("Lütfen paranızı alınız", timeout=15000)
        expect(page.locator("#cash .note")).to_have_count(4)
        expect(page.locator("#cash-mouth")).to_have_class("dispenser__mouth is-glowing")
        expect(page.locator("#receipt")).to_have_class("receipt is-printing is-done", timeout=5000)
        expect(page.locator("#receipt-text")).to_contain_text("İYİ GÜNLER")
        expect(page.locator("#receipt-text")).to_contain_text("300,00 TL")
        page.wait_for_timeout(900)
        shot(page, f"{prefix}14-tr-take-cash")
        page.click("#cash")
        expect(page.locator(".scr-title")).to_have_text("Lütfen kartınızı alınız", timeout=5000)
        expect(page.locator(".scr-title")).to_have_text("Demo Bank'a hoş geldiniz", timeout=8000)
        with page.expect_download() as dl:
            page.click("#receipt")  # the receipt stays out until the next card and can be saved
        assert dl.value.suggested_filename.startswith("demo-bank-receipt-")
        if not prefix:
            dl.value.save_as(os.path.join(OUT, "15-receipt.png"))
            print("saved 15-receipt")
        page.click('.lang-switch [data-lang="en"]')
        expect(page.locator(".scr-title")).to_have_text("Welcome to Demo Bank")
        browser.close()
        if errors:
            raise SystemExit(f"Browser errors: {errors}")
        print(prefix or "desktop", "walkthrough OK")


if __name__ == "__main__":
    run({"width": 1440, "height": 1000}, "")
    run({"width": 390, "height": 844}, "mobile-")
