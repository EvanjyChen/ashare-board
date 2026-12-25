import unittest

from update_connect import parse


def quote(buy, sell, suffix=''):
    return (f"var VALID_DATE{suffix} = '2014-11-17';"
            f"var BUY_PRICE{suffix} = '{buy}';"
            f"var SELL_PRICE{suffix} = '{sell}';")


class ConnectTests(unittest.TestCase):
    def test_settlement_retains_published_sides(self):
        # ChinaClear's opening-day example: the buy ratio exceeded the sell ratio.
        text = quote(.77, .81) + quote(.79143, .79017, '_clear')
        self.assertEqual(parse(text, '_clear'), {
            'date': '2014-11-17', 'buy': .79143, 'sell': .79017, 'mid': .7908,
        })
        self.assertEqual(parse(text)['mid'], .79)

    def test_reference_still_requires_ordered_prices(self):
        with self.assertRaises(ValueError):
            parse(quote(.79143, .79017))

    def test_both_sides_must_be_in_range(self):
        for suffix in ('', '_clear'):
            for bad in ('nan', 'inf', '0', '0.1', '2', '-1', '--'):
                for pair in ((bad, .85), (.85, bad)):
                    with self.subTest(suffix=suffix, pair=pair), self.assertRaises(ValueError):
                        parse(quote(*pair, suffix))


if __name__ == '__main__':
    unittest.main()
