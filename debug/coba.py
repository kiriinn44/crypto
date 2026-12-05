def hitung_diskon(harga, persen):
    """
    Fungsi untuk menghitung harga setelah diskon.

    Args:
        harga (float): Harga awal.
        persen (float): Persentase diskon (misalnya 20 untuk 20%).

    Returns:
        float: Harga setelah diskon.
    """
    if persen < 0 or persen > 100:
        raise ValueError("Persentase diskon harus antara 0 dan 100.")
    
    diskon = harga * (persen / 100)
    harga_setelah_diskon = harga - diskon
    return harga_setelah_diskon