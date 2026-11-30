using System.Text.RegularExpressions;

namespace ConstructionSuite.Domain.Common;

/// <summary>
/// Codes become parts of hierarchy paths ("/PRJ-001/A100/U110"), so they are
/// limited to letters, digits, '-', '_' and '.', starting with a letter or digit.
/// Codes are stored in upper case (as in SP3D / E3D naming), so "u-100" and "U-100" are the same code.
/// </summary>
public static partial class Codes
{
    public const int MaxLength = 50;

    [GeneratedRegex("^[A-Za-z0-9][A-Za-z0-9._-]*$")]
    private static partial Regex Pattern();

    /// <summary>Trims, upper-cases and validates a code.</summary>
    public static string Normalise(string? code, string label)
    {
        var c = code?.Trim().ToUpperInvariant();
        Validate(c, label);
        return c!;
    }

    public static void Validate(string? code, string label)
    {
        if (string.IsNullOrWhiteSpace(code)) throw new DomainException($"{label} is required.");
        if (code.Length > MaxLength) throw new DomainException($"{label} cannot be longer than {MaxLength} characters.");
        if (!Pattern().IsMatch(code))
            throw new DomainException($"{label} '{code}' may only use letters, digits, '-', '_' and '.', and must start with a letter or digit.");
    }
}
