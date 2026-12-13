<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            // Integration suites retain synthetic rows between runs. Faker uniqueness is process-local.
            'email' => 'test-'.Str::uuid().'@example.test',
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
        ];
    }

    /**
     * The runtime role cannot insert `email_verified_at` (M6-05 S1-01). It inserts the account unverified and then
     * verifies it through the guarded function. Roles that may insert the column, and SQLite, store it directly.
     *
     * @param  Collection<int, User>  $results
     */
    protected function store(Collection $results)
    {
        $verify = [];
        foreach ($results as $key => $user) {
            $connection = $user->getConnection();
            if ($connection->getDriverName() === 'pgsql'
                && ! $connection->selectOne("SELECT has_column_privilege('public.users', 'email_verified_at', 'INSERT') AS allowed")->allowed) {
                $verify[$key] = $user->email_verified_at !== null;
                $user->offsetUnset('email_verified_at');
            }
        }
        parent::store($results);
        foreach (array_keys(array_filter($verify)) as $key) {
            static::verify($results[$key]);
        }
    }

    /** Verifies an account as itself through the guarded function, restoring any actor already set. */
    public static function verify(User $user): void
    {
        $connection = $user->getConnection();
        $connection->transaction(function () use ($connection, $user): void {
            $previous = $connection->selectOne("SELECT current_setting('app.actor_id', true) AS actor")->actor;
            $connection->selectOne("SELECT set_config('app.actor_id', ?, true)", [(string) $user->id]);
            $user->markEmailAsVerified();
            $connection->selectOne("SELECT set_config('app.actor_id', ?, true)", [(string) $previous]);
        });
    }

    /**
     * Indicate that the model's email address should be unverified.
     */
    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }
}
